import crypto from 'crypto';
import ParkingLot from '../models/ParkingLot.js';
import ParkingSlot from '../models/ParkingSlot.js';
import Vehicle from '../models/Vehicle.js';
import User from '../models/User.js';
import Reservation from '../models/Reservation.js';
import {
  generateBookingCode,
  generateBookingQR,
  getSingleLotAvailability,
} from '../utils/parkingHelpers.js';
import {
  emitLotAvailability,
  emitReservationUpdate,
  emitSlotUpdate,
} from '../socket/socketManager.js';
import { createAndEmitNotification } from '../utils/notificationHelper.js';

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export const createReservation = async (req, res, next) => {
  let claimedSlot = null;

  try {
    const { lotId, slotId, vehicleId, startTime, durationHours = 2, paymentMethod = 'card', notes = '' } =
      req.body;

    if (!lotId || !slotId || !vehicleId) {
      res.status(400);
      throw new Error('Parking lot, slot, and vehicle are required');
    }

    const hours = Number(durationHours);
    if (Number.isNaN(hours) || hours < 1 || hours > 72) {
      res.status(400);
      throw new Error('Duration must be between 1 and 72 hours');
    }

    const [lot, vehicle] = await Promise.all([
      ParkingLot.findById(lotId),
      Vehicle.findOne({ _id: vehicleId, user: req.user._id }),
    ]);

    if (!lot || !lot.isActive) {
      res.status(404);
      throw new Error('Parking lot not found or currently inactive');
    }

    if (!vehicle) {
      res.status(404);
      throw new Error('Selected vehicle not found in your account');
    }

    // Atomically claim the slot only if it is currently available
    claimedSlot = await ParkingSlot.findOneAndUpdate(
      { _id: slotId, lot: lot._id, status: 'available' },
      { $set: { status: 'reserved' } },
      { new: true }
    );

    if (!claimedSlot) {
      res.status(409);
      throw new Error('Selected parking slot is no longer available. Please choose another slot.');
    }

    // Validate compatibility: exact category match, or valet slot for 4-wheeler/EV
    const isCompatible =
      vehicle.category === claimedSlot.category ||
      (claimedSlot.category === 'valet' &&
        ['four-wheeler', 'ev', 'valet'].includes(vehicle.category));

    if (!isCompatible) {
      // Rollback slot claim
      await ParkingSlot.findByIdAndUpdate(claimedSlot._id, {
        $set: { status: 'available', currentReservation: null },
      });
      claimedSlot = null;
      res.status(400);
      throw new Error(
        `Your ${vehicle.category} vehicle is not compatible with ${claimedSlot.category} slot ${claimedSlot?.slotNumber || ''}`
      );
    }

    const start = startTime ? new Date(startTime) : new Date();
    const end = new Date(start.getTime() + hours * 60 * 60 * 1000);
    const hourlyRate = Number(lot.pricing[claimedSlot.category] || 50);
    const totalAmount = Number((hourlyRate * hours).toFixed(2));

    const bookingCode = generateBookingCode();
    const { qrToken, qrCodeDataUrl } = await generateBookingQR(bookingCode);
    const cancellationDeadline = new Date(Date.now() + FIVE_MINUTES_MS);

    const reservation = await Reservation.create({
      bookingCode,
      user: req.user._id,
      vehicle: vehicle._id,
      vehicleSnapshot: {
        plateNumber: vehicle.plateNumber,
        make: vehicle.make,
        model: vehicle.model,
        color: vehicle.color,
        category: vehicle.category,
      },
      lot: lot._id,
      slot: claimedSlot._id,
      vehicleCategory: claimedSlot.category,
      startTime: start,
      endTime: end,
      durationHours: hours,
      hourlyRate,
      totalAmount,
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentHistory: [
        {
          transactionId: `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          type: 'initial',
          method: ['card', 'upi', 'wallet'].includes(paymentMethod) ? paymentMethod : 'card',
          amount: totalAmount,
          status: 'success',
          timestamp: new Date(),
        },
      ],
      qrToken,
      qrCodeDataUrl,
      cancellationDeadline,
      notes,
    });

    claimedSlot.currentReservation = reservation._id;
    await claimedSlot.save();

    const populated = await Reservation.findById(reservation._id)
      .populate('lot', 'name address city pricing location')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('vehicle', 'plateNumber make model color category');

    const availability = await getSingleLotAvailability(lot._id);
    emitSlotUpdate(lot._id, claimedSlot);
    emitLotAvailability(lot._id, availability);
    emitReservationUpdate(req.user._id, populated);

    await createAndEmitNotification({
      userId: req.user._id,
      title: 'Booking Confirmed',
      message: `Your booking ${bookingCode} at ${lot.name} (Slot ${claimedSlot.slotNumber}) is confirmed for ${hours}h. Total paid: ₹${totalAmount}.`,
      type: 'booking_confirmed',
      reservationId: reservation._id,
    });

    res.status(201).json({
      success: true,
      message: 'Reservation confirmed! QR code generated.',
      data: populated,
    });
  } catch (error) {
    if (claimedSlot) {
      await ParkingSlot.findByIdAndUpdate(claimedSlot._id, {
        $set: { status: 'available', currentReservation: null },
      }).catch(() => {});
    }
    next(error);
  }
};

export const adminGenerateCheckInQR = async (req, res, next) => {
  let claimedSlot = null;

  try {
    const {
      lotId,
      slotId,
      userId,
      plateNumber,
      vehicleMake = 'Walk-In',
      vehicleModel = 'Vehicle',
      durationHours = 2,
      paymentMethod = 'upi',
      autoCheckIn = false,
    } = req.body;

    if (!lotId) {
      res.status(400);
      throw new Error('Parking lot is required');
    }

    const hours = Number(durationHours);
    if (Number.isNaN(hours) || hours < 1 || hours > 72) {
      res.status(400);
      throw new Error('Duration must be between 1 and 72 hours');
    }

    const lot = await ParkingLot.findById(lotId);
    if (!lot) {
      res.status(404);
      throw new Error('Parking lot not found');
    }

    const targetStatus = autoCheckIn ? 'occupied' : 'reserved';
    const slotQuery = slotId
      ? { _id: slotId, lot: lot._id, status: 'available' }
      : { lot: lot._id, status: 'available' };

    claimedSlot = await ParkingSlot.findOneAndUpdate(
      slotQuery,
      { $set: { status: targetStatus } },
      { new: true }
    );

    if (!claimedSlot) {
      res.status(409);
      throw new Error('Selected slot is no longer available');
    }

    const targetUser = userId ? await User.findById(userId) : req.user;
    const owner = targetUser || req.user;

    let matchedVehicle = null;
    if (targetUser) {
      matchedVehicle =
        (await Vehicle.findOne({ user: owner._id, category: claimedSlot.category })) ||
        (await Vehicle.findOne({ user: owner._id, isDefault: true })) ||
        (await Vehicle.findOne({ user: owner._id }));
    }

    const cleanPlate = (plateNumber || matchedVehicle?.plateNumber || 'WALK-IN').toUpperCase().trim();
    const start = new Date();
    const end = new Date(start.getTime() + hours * 60 * 60 * 1000);
    const hourlyRate = Number(lot.pricing?.[claimedSlot.category] || 50);
    const totalAmount = Number((hourlyRate * hours).toFixed(2));

    const bookingCode = generateBookingCode();
    const { qrToken, qrCodeDataUrl } = await generateBookingQR(bookingCode);

    const reservation = await Reservation.create({
      bookingCode,
      user: owner._id,
      vehicle: matchedVehicle?._id || null,
      vehicleSnapshot: {
        plateNumber: cleanPlate,
        make: plateNumber ? vehicleMake.trim() : matchedVehicle?.make || 'Walk-In',
        model: plateNumber ? vehicleModel.trim() : matchedVehicle?.model || 'Vehicle',
        color: matchedVehicle?.color || 'N/A',
        category: claimedSlot.category,
      },
      lot: lot._id,
      slot: claimedSlot._id,
      vehicleCategory: claimedSlot.category,
      startTime: start,
      endTime: end,
      durationHours: hours,
      hourlyRate,
      totalAmount,
      status: autoCheckIn ? 'checked_in' : 'confirmed',
      paymentStatus: 'paid',
      paymentHistory: [
        {
          transactionId: `ADM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          type: 'initial',
          method: ['card', 'upi', 'wallet'].includes(paymentMethod) ? paymentMethod : 'upi',
          amount: totalAmount,
          status: 'success',
          timestamp: start,
        },
      ],
      qrToken,
      qrCodeDataUrl,
      cancellationDeadline: new Date(start.getTime() + FIVE_MINUTES_MS),
      checkInTime: autoCheckIn ? start : null,
      notes: 'Generated via Admin QR Gate Desk',
    });

    claimedSlot.currentReservation = reservation._id;
    await claimedSlot.save();

    const populated = await Reservation.findById(reservation._id)
      .populate('lot', 'name address city pricing location')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('vehicle', 'plateNumber make model color category')
      .populate('user', 'name email phone');

    const availability = await getSingleLotAvailability(lot._id);
    emitSlotUpdate(lot._id, claimedSlot);
    emitLotAvailability(lot._id, availability);
    emitReservationUpdate(owner._id, populated);

    await createAndEmitNotification({
      userId: owner._id,
      title: autoCheckIn ? 'Checked In at Gate' : 'Booking Pass Issued',
      message: autoCheckIn
        ? `You have been checked in at ${lot.name} (Slot ${claimedSlot.slotNumber}) with booking ${bookingCode}.`
        : `Booking ${bookingCode} at ${lot.name} (Slot ${claimedSlot.slotNumber}) is ready. Show your QR pass at the gate to check in.`,
      type: autoCheckIn ? 'checked_in' : 'booking_confirmed',
      reservationId: reservation._id,
    });

    res.status(201).json({
      success: true,
      message: autoCheckIn
        ? `Walk-in checked in & QR pass generated (${bookingCode})`
        : `Auto check-in QR pass generated (${bookingCode})`,
      data: populated,
    });
  } catch (error) {
    if (claimedSlot) {
      await ParkingSlot.findByIdAndUpdate(claimedSlot._id, {
        $set: { status: 'available', currentReservation: null },
      }).catch(() => {});
    }
    next(error);
  }
};

export const getMyReservations = async (req, res, next) => {
  try {
    const reservations = await Reservation.find({ user: req.user._id })
      .populate('lot', 'name address city pricing location')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('vehicle', 'plateNumber make model color category')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: reservations,
    });
  } catch (error) {
    next(error);
  }
};

export const getReservationById = async (req, res, next) => {
  try {
    const reservation = await Reservation.findById(req.params.id)
      .populate('lot', 'name address city pricing location')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('vehicle', 'plateNumber make model color category')
      .populate('user', 'name email phone');

    if (!reservation) {
      res.status(404);
      throw new Error('Reservation not found');
    }

    if (
      String(reservation.user._id) !== String(req.user._id) &&
      req.user.role !== 'admin'
    ) {
      res.status(403);
      throw new Error('Not authorized to view this reservation');
    }

    res.json({
      success: true,
      data: reservation,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelReservation = async (req, res, next) => {
  try {
    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) {
      res.status(404);
      throw new Error('Reservation not found');
    }

    const isOwner = String(reservation.user) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      res.status(403);
      throw new Error('Not authorized to cancel this reservation');
    }

    if (reservation.status !== 'confirmed') {
      res.status(400);
      throw new Error(`Cannot cancel a reservation with status "${reservation.status}"`);
    }

    const now = new Date();
    if (!isAdmin && now > reservation.cancellationDeadline) {
      res.status(400);
      throw new Error('The 5-minute free cancellation window has expired for this reservation');
    }

    reservation.status = 'cancelled';
    reservation.paymentStatus = 'refunded';
    reservation.cancelledAt = now;
    reservation.paymentHistory.push({
      transactionId: `RFND-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      type: 'refund',
      method: 'refund',
      amount: reservation.totalAmount,
      status: 'refunded',
      timestamp: now,
    });

    await reservation.save();

    const slot = await ParkingSlot.findByIdAndUpdate(
      reservation.slot,
      { $set: { status: 'available', currentReservation: null } },
      { new: true }
    );

    const populated = await Reservation.findById(reservation._id)
      .populate('lot', 'name address city pricing location')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('vehicle', 'plateNumber make model color category');

    const availability = await getSingleLotAvailability(reservation.lot);
    if (slot) emitSlotUpdate(reservation.lot, slot);
    emitLotAvailability(reservation.lot, availability);
    emitReservationUpdate(reservation.user, populated);

    await createAndEmitNotification({
      userId: reservation.user,
      title: 'Booking Cancelled & Refunded',
      message: `Booking ${reservation.bookingCode} at ${populated.lot?.name || 'parking lot'} was cancelled. Full refund of ₹${reservation.totalAmount} initiated.`,
      type: 'booking_cancelled',
      reservationId: reservation._id,
    });

    res.json({
      success: true,
      message: 'Reservation cancelled and full refund initiated',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

export const extendReservation = async (req, res, next) => {
  try {
    const { additionalHours, paymentMethod = 'card' } = req.body;
    const extraHours = Number(additionalHours);

    if (Number.isNaN(extraHours) || extraHours < 1 || extraHours > 24) {
      res.status(400);
      throw new Error('Extension duration must be between 1 and 24 hours');
    }

    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) {
      res.status(404);
      throw new Error('Reservation not found');
    }

    if (String(reservation.user) !== String(req.user._id) && req.user.role !== 'admin') {
      res.status(403);
      throw new Error('Not authorized to extend this reservation');
    }

    if (!['confirmed', 'checked_in'].includes(reservation.status)) {
      res.status(400);
      throw new Error('Only active confirmed or checked-in reservations can be extended');
    }

    const additionalAmount = Number((reservation.hourlyRate * extraHours).toFixed(2));
    reservation.endTime = new Date(reservation.endTime.getTime() + extraHours * 60 * 60 * 1000);
    reservation.durationHours += extraHours;
    reservation.totalAmount = Number((reservation.totalAmount + additionalAmount).toFixed(2));
    reservation.extensionCount += 1;
    reservation.paymentHistory.push({
      transactionId: `EXT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      type: 'extension',
      method: ['card', 'upi', 'wallet'].includes(paymentMethod) ? paymentMethod : 'card',
      amount: additionalAmount,
      status: 'success',
      timestamp: new Date(),
    });

    await reservation.save();

    const populated = await Reservation.findById(reservation._id)
      .populate('lot', 'name address city pricing location')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('vehicle', 'plateNumber make model color category');

    emitReservationUpdate(reservation.user, populated);

    await createAndEmitNotification({
      userId: reservation.user,
      title: 'Booking Extended',
      message: `Booking ${reservation.bookingCode} at ${populated.lot?.name || 'parking lot'} was extended by ${extraHours} hour(s). New total: ₹${reservation.totalAmount}.`,
      type: 'booking_extended',
      reservationId: reservation._id,
    });

    res.json({
      success: true,
      message: `Reservation extended by ${extraHours} hour(s)`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyQRCodeGate = async (req, res, next) => {
  try {
    const { qrPayload, bookingCode, action = 'auto' } = req.body;
    const rawInput = (qrPayload || bookingCode || '').trim();

    if (!rawInput) {
      res.status(400);
      throw new Error('QR payload or booking code is required');
    }

    let reservation = await Reservation.findOne({
      $or: [{ qrToken: rawInput }, { bookingCode: rawInput.toUpperCase() }],
    });

    // Also allow extracting booking code if PARKEASE:PK-XXXXXX:... format was used
    if (!reservation && rawInput.startsWith('PARKEASE:')) {
      const parts = rawInput.split(':');
      if (parts[1]) {
        reservation = await Reservation.findOne({ bookingCode: parts[1].toUpperCase() });
      }
    }

    if (!reservation) {
      res.status(404);
      throw new Error('Invalid QR code or booking code. No matching reservation found.');
    }

    let resolvedAction = action;
    if (action === 'auto') {
      if (reservation.status === 'confirmed') resolvedAction = 'check_in';
      else if (reservation.status === 'checked_in') resolvedAction = 'check_out';
      else {
        res.status(400);
        throw new Error(`Reservation ${reservation.bookingCode} is already ${reservation.status}`);
      }
    }

    const now = new Date();
    let updatedSlot = null;

    if (resolvedAction === 'check_in') {
      if (reservation.status !== 'confirmed') {
        res.status(400);
        throw new Error(`Cannot check in: reservation is ${reservation.status}`);
      }
      reservation.status = 'checked_in';
      reservation.checkInTime = now;
      await reservation.save();

      updatedSlot = await ParkingSlot.findByIdAndUpdate(
        reservation.slot,
        { $set: { status: 'occupied', currentReservation: reservation._id } },
        { new: true }
      );
    } else if (resolvedAction === 'check_out') {
      if (reservation.status !== 'checked_in') {
        res.status(400);
        throw new Error(`Cannot check out: reservation is ${reservation.status}`);
      }
      reservation.status = 'completed';
      reservation.checkOutTime = now;
      await reservation.save();

      updatedSlot = await ParkingSlot.findByIdAndUpdate(
        reservation.slot,
        { $set: { status: 'available', currentReservation: null } },
        { new: true }
      );
    } else {
      res.status(400);
      throw new Error('Invalid gate action');
    }

    const populated = await Reservation.findById(reservation._id)
      .populate('lot', 'name address city pricing location')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('vehicle', 'plateNumber make model color category')
      .populate('user', 'name email phone');

    const availability = await getSingleLotAvailability(reservation.lot);
    if (updatedSlot) emitSlotUpdate(reservation.lot, updatedSlot);
    emitLotAvailability(reservation.lot, availability);
    emitReservationUpdate(reservation.user._id, populated);

    await createAndEmitNotification({
      userId: reservation.user._id,
      title: resolvedAction === 'check_in' ? 'Checked In Successfully' : 'Checked Out Successfully',
      message:
        resolvedAction === 'check_in'
          ? `Welcome! You checked in at ${populated.lot?.name || 'parking lot'} (Slot ${populated.slot?.slotNumber}). Booking ${reservation.bookingCode} is active.`
          : `Checked out from ${populated.lot?.name || 'parking lot'} (Slot ${populated.slot?.slotNumber}). Booking ${reservation.bookingCode} is completed (Total: ₹${reservation.totalAmount}). Thank you for parking with ParkEase!`,
      type: resolvedAction === 'check_in' ? 'checked_in' : 'checked_out',
      reservationId: reservation._id,
    });

    res.json({
      success: true,
      action: resolvedAction,
      message:
        resolvedAction === 'check_in'
          ? `Check-in verified for ${reservation.bookingCode} (Slot ${populated.slot?.slotNumber})`
          : `Check-out completed for ${reservation.bookingCode} (Slot ${populated.slot?.slotNumber} is now available)`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllReservationsAdmin = async (req, res, next) => {
  try {
    const { status, lotId, search } = req.query;
    const filter = {};

    if (status && status !== 'all') {
      filter.status = status;
    }
    if (lotId && lotId !== 'all') {
      filter.lot = lotId;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { bookingCode: regex },
        { 'vehicleSnapshot.plateNumber': regex },
      ];
    }

    const reservations = await Reservation.find(filter)
      .populate('lot', 'name address city')
      .populate('slot', 'slotNumber floor zone category status')
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({
      success: true,
      count: reservations.length,
      data: reservations,
    });
  } catch (error) {
    next(error);
  }
};
