import ParkingLot from '../models/ParkingLot.js';
import ParkingSlot, { SLOT_STATUSES } from '../models/ParkingSlot.js';
import Reservation from '../models/Reservation.js';
import { VEHICLE_CATEGORIES } from '../models/Vehicle.js';
import {
  getLotAvailabilityMap,
  getSingleLotAvailability,
  haversineDistanceKm,
} from '../utils/parkingHelpers.js';
import { emitLotAvailability, emitSlotUpdate } from '../socket/socketManager.js';

export const getParkingLots = async (req, res, next) => {
  try {
    const { lat, lng, radius, search, category, includeInactive } = req.query;

    const filter = {};
    if (includeInactive !== 'true') {
      filter.isActive = true;
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { address: regex }, { city: regex }];
    }

    const lots = await ParkingLot.find(filter).lean();
    const lotIds = lots.map((l) => l._id);
    const availabilityMap = await getLotAvailabilityMap(lotIds);

    const parsedLat = lat !== undefined && lat !== '' ? Number(lat) : null;
    const parsedLng = lng !== undefined && lng !== '' ? Number(lng) : null;
    const parsedRadius = radius !== undefined && radius !== '' ? Number(radius) : null;

    let enriched = lots.map((lot) => {
      const lotLng = lot.location?.coordinates?.[0];
      const lotLat = lot.location?.coordinates?.[1];
      const availability = availabilityMap[String(lot._id)] || {
        totalSlots: 0,
        availableSlots: 0,
        reservedSlots: 0,
        occupiedSlots: 0,
        maintenanceSlots: 0,
        byCategory: {},
      };

      const distanceKm =
        parsedLat !== null && parsedLng !== null && !Number.isNaN(parsedLat) && !Number.isNaN(parsedLng)
          ? haversineDistanceKm(parsedLat, parsedLng, lotLat, lotLng)
          : null;

      return {
        ...lot,
        lat: lotLat,
        lng: lotLng,
        distanceKm,
        ...availability,
      };
    });

    if (parsedRadius !== null && !Number.isNaN(parsedRadius) && parsedRadius > 0 && parsedLat !== null && parsedLng !== null) {
      enriched = enriched.filter((lot) => lot.distanceKm !== null && lot.distanceKm <= parsedRadius);
    }

    if (category && VEHICLE_CATEGORIES.includes(category)) {
      enriched = enriched.filter((lot) => (lot.byCategory?.[category]?.total || 0) > 0);
    }

    if (parsedLat !== null && parsedLng !== null) {
      enriched.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    } else {
      enriched.sort((a, b) => b.availableSlots - a.availableSlots);
    }

    res.json({
      success: true,
      count: enriched.length,
      data: enriched,
    });
  } catch (error) {
    next(error);
  }
};

export const getParkingLotById = async (req, res, next) => {
  try {
    const lot = await ParkingLot.findById(req.params.id).lean();
    if (!lot) {
      res.status(404);
      throw new Error('Parking lot not found');
    }

    const slots = await ParkingSlot.find({ lot: lot._id })
      .sort({ floor: 1, slotNumber: 1 })
      .lean();

    const availability = await getSingleLotAvailability(lot._id);

    res.json({
      success: true,
      data: {
        ...lot,
        lat: lot.location?.coordinates?.[1],
        lng: lot.location?.coordinates?.[0],
        ...availability,
        slots,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createParkingLot = async (req, res, next) => {
  try {
    const {
      name,
      address,
      city,
      description,
      lat,
      lng,
      pricing,
      amenities,
      operatingHours,
      slotConfig,
    } = req.body;

    if (!name || !address || !city || lat === undefined || lng === undefined) {
      res.status(400);
      throw new Error('Name, address, city, latitude, and longitude are required');
    }

    const lot = await ParkingLot.create({
      name: name.trim(),
      address: address.trim(),
      city: city.trim(),
      description: description?.trim() || '',
      location: {
        type: 'Point',
        coordinates: [Number(lng), Number(lat)],
      },
      pricing: {
        'two-wheeler': Number(pricing?.['two-wheeler'] ?? 20),
        'four-wheeler': Number(pricing?.['four-wheeler'] ?? 50),
        ev: Number(pricing?.ev ?? 70),
        valet: Number(pricing?.valet ?? 120),
      },
      amenities: Array.isArray(amenities) ? amenities : ['24/7 Access', 'CCTV Surveillance'],
      operatingHours: operatingHours || '24/7',
      createdBy: req.user._id,
    });

    // Auto-generate initial slots if slotConfig provided
    const config = slotConfig || {
      'two-wheeler': 4,
      'four-wheeler': 8,
      ev: 4,
      valet: 2,
    };

    const prefixes = {
      'two-wheeler': 'TW',
      'four-wheeler': 'FW',
      ev: 'EV',
      valet: 'VL',
    };

    const slotsToInsert = [];
    for (const cat of VEHICLE_CATEGORIES) {
      const count = Math.max(0, Math.min(50, Number(config[cat] || 0)));
      for (let i = 1; i <= count; i++) {
        slotsToInsert.push({
          lot: lot._id,
          slotNumber: `${prefixes[cat]}-${String(i).padStart(2, '0')}`,
          floor: cat === 'two-wheeler' ? 'Ground' : cat === 'valet' ? 'VIP Bay' : 'Level 1',
          zone: `Zone ${prefixes[cat]}`,
          category: cat,
          status: 'available',
        });
      }
    }

    if (slotsToInsert.length > 0) {
      await ParkingSlot.insertMany(slotsToInsert);
    }

    const availability = await getSingleLotAvailability(lot._id);

    res.status(201).json({
      success: true,
      message: 'Parking lot created successfully',
      data: {
        ...lot.toObject(),
        lat: lot.location.coordinates[1],
        lng: lot.location.coordinates[0],
        ...availability,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateParkingLot = async (req, res, next) => {
  try {
    const lot = await ParkingLot.findById(req.params.id);
    if (!lot) {
      res.status(404);
      throw new Error('Parking lot not found');
    }

    const { name, address, city, description, lat, lng, pricing, amenities, operatingHours, isActive } =
      req.body;

    if (name !== undefined) lot.name = name.trim();
    if (address !== undefined) lot.address = address.trim();
    if (city !== undefined) lot.city = city.trim();
    if (description !== undefined) lot.description = description.trim();
    if (operatingHours !== undefined) lot.operatingHours = operatingHours;
    if (isActive !== undefined) lot.isActive = Boolean(isActive);
    if (Array.isArray(amenities)) lot.amenities = amenities;

    if (lat !== undefined && lng !== undefined) {
      lot.location = {
        type: 'Point',
        coordinates: [Number(lng), Number(lat)],
      };
    }

    if (pricing) {
      for (const cat of VEHICLE_CATEGORIES) {
        if (pricing[cat] !== undefined) {
          lot.pricing[cat] = Number(pricing[cat]);
        }
      }
    }

    await lot.save();
    const availability = await getSingleLotAvailability(lot._id);
    emitLotAvailability(lot._id, availability);

    res.json({
      success: true,
      message: 'Parking lot updated successfully',
      data: {
        ...lot.toObject(),
        lat: lot.location.coordinates[1],
        lng: lot.location.coordinates[0],
        ...availability,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteParkingLot = async (req, res, next) => {
  try {
    const lot = await ParkingLot.findById(req.params.id);
    if (!lot) {
      res.status(404);
      throw new Error('Parking lot not found');
    }

    const activeCount = await Reservation.countDocuments({
      lot: lot._id,
      status: { $in: ['confirmed', 'checked_in'] },
    });

    if (activeCount > 0) {
      res.status(400);
      throw new Error('Cannot delete parking lot with active reservations');
    }

    await ParkingSlot.deleteMany({ lot: lot._id });
    await lot.deleteOne();

    res.json({
      success: true,
      message: 'Parking lot deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const addSlotsToLot = async (req, res, next) => {
  try {
    const lot = await ParkingLot.findById(req.params.id);
    if (!lot) {
      res.status(404);
      throw new Error('Parking lot not found');
    }

    const { slotNumber, prefix, count = 1, category = 'four-wheeler', floor = 'Level 1', zone = 'Zone A' } =
      req.body;

    if (!VEHICLE_CATEGORIES.includes(category)) {
      res.status(400);
      throw new Error('Invalid slot category');
    }

    const createdSlots = [];

    if (slotNumber) {
      const slot = await ParkingSlot.create({
        lot: lot._id,
        slotNumber: slotNumber.toUpperCase().trim(),
        category,
        floor,
        zone,
        status: 'available',
      });
      createdSlots.push(slot);
    } else {
      const existingSlots = await ParkingSlot.find({ lot: lot._id }).select('slotNumber');
      const existingSet = new Set(existingSlots.map((s) => s.slotNumber));
      const basePrefix = (prefix || category.slice(0, 2)).toUpperCase();
      let idx = 1;
      const targetCount = Math.max(1, Math.min(30, Number(count)));

      while (createdSlots.length < targetCount) {
        const candidate = `${basePrefix}-${String(idx).padStart(2, '0')}`;
        idx++;
        if (!existingSet.has(candidate)) {
          existingSet.add(candidate);
          const slot = await ParkingSlot.create({
            lot: lot._id,
            slotNumber: candidate,
            category,
            floor,
            zone,
            status: 'available',
          });
          createdSlots.push(slot);
        }
      }
    }

    const availability = await getSingleLotAvailability(lot._id);
    for (const slot of createdSlots) {
      emitSlotUpdate(lot._id, slot);
    }
    emitLotAvailability(lot._id, availability);

    res.status(201).json({
      success: true,
      message: `${createdSlots.length} slot(s) added successfully`,
      data: createdSlots,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSlotStatus = async (req, res, next) => {
  try {
    const { id: lotId, slotId } = req.params;
    const { status, category, floor, zone } = req.body;

    const slot = await ParkingSlot.findOne({ _id: slotId, lot: lotId });
    if (!slot) {
      res.status(404);
      throw new Error('Parking slot not found');
    }

    if (status) {
      if (!SLOT_STATUSES.includes(status)) {
        res.status(400);
        throw new Error(`Invalid status. Allowed: ${SLOT_STATUSES.join(', ')}`);
      }
      slot.status = status;
      if (status === 'available' || status === 'maintenance') {
        slot.currentReservation = null;
      }
    }

    if (category && VEHICLE_CATEGORIES.includes(category)) {
      slot.category = category;
    }
    if (floor !== undefined) slot.floor = floor;
    if (zone !== undefined) slot.zone = zone;

    await slot.save();

    const availability = await getSingleLotAvailability(lotId);
    emitSlotUpdate(lotId, slot);
    emitLotAvailability(lotId, availability);

    res.json({
      success: true,
      message: 'Slot updated successfully',
      data: slot,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSlot = async (req, res, next) => {
  try {
    const { id: lotId, slotId } = req.params;
    const slot = await ParkingSlot.findOne({ _id: slotId, lot: lotId });
    if (!slot) {
      res.status(404);
      throw new Error('Parking slot not found');
    }

    if (slot.status === 'reserved' || slot.status === 'occupied') {
      res.status(400);
      throw new Error('Cannot delete a slot that is currently reserved or occupied');
    }

    await slot.deleteOne();
    const availability = await getSingleLotAvailability(lotId);
    emitLotAvailability(lotId, availability);

    res.json({
      success: true,
      message: 'Slot deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
