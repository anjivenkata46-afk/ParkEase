import crypto from 'crypto';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';
import Vehicle from '../models/Vehicle.js';
import ParkingLot from '../models/ParkingLot.js';
import ParkingSlot from '../models/ParkingSlot.js';
import Reservation from '../models/Reservation.js';
import { generateBookingCode, generateBookingQR } from '../utils/parkingHelpers.js';

dotenv.config();

const SAMPLE_CUSTOMERS = [
  {
    name: 'Vikram Patel',
    email: 'vikram.patel@example.com',
    phone: '+91 98201 33441',
    vehicle: {
      plateNumber: 'KA-04-MN-2281',
      make: 'Maruti Suzuki',
      model: 'Grand Vitara',
      color: 'Celestial Blue',
      category: 'four-wheeler',
    },
    booking: { lotIndex: 1, status: 'checked_in', hours: 3, daysAgo: 0 },
  },
  {
    name: 'Sneha Reddy',
    email: 'sneha.reddy@example.com',
    phone: '+91 99012 77882',
    vehicle: {
      plateNumber: 'KA-01-EV-5509',
      make: 'MG',
      model: 'ZS EV',
      color: 'Glaze Red',
      category: 'ev',
    },
    booking: { lotIndex: 2, status: 'confirmed', hours: 2, daysAgo: 0 },
  },
  {
    name: 'Karthik Iyer',
    email: 'karthik.iyer@example.com',
    phone: '+91 98455 61209',
    vehicle: {
      plateNumber: 'KA-03-TW-8834',
      make: 'TVS',
      model: 'iQube Electric',
      color: 'Pearl White',
      category: 'two-wheeler',
    },
    booking: { lotIndex: 4, status: 'completed', hours: 4, daysAgo: 1 },
  },
  {
    name: 'Ananya Verma',
    email: 'ananya.verma@example.com',
    phone: '+91 97390 44128',
    vehicle: {
      plateNumber: 'KA-05-LX-9007',
      make: 'BMW',
      model: '330Li',
      color: 'Mineral White',
      category: 'valet',
    },
    booking: { lotIndex: 2, status: 'completed', hours: 3, daysAgo: 2 },
  },
  {
    name: 'Siddharth Rao',
    email: 'siddharth.rao@example.com',
    phone: '+91 96114 50923',
    vehicle: {
      plateNumber: 'KA-51-HT-3142',
      make: 'Kia',
      model: 'Seltos GTX',
      color: 'Aurora Black',
      category: 'four-wheeler',
    },
    booking: { lotIndex: 5, status: 'confirmed', hours: 4, daysAgo: 0 },
  },
  {
    name: 'Meera Krishnan',
    email: 'meera.krishnan@example.com',
    phone: '+91 98862 19405',
    vehicle: {
      plateNumber: 'KA-02-EV-6721',
      make: 'Hyundai',
      model: 'Ioniq 5',
      color: 'Gravity Gold',
      category: 'ev',
    },
    booking: { lotIndex: 0, status: 'completed', hours: 5, daysAgo: 3 },
  },
];

const run = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/Parkease';
  await mongoose.connect(mongoUri);

  const lots = await ParkingLot.find({ isActive: true }).sort({ createdAt: 1 });
  if (lots.length === 0) {
    throw new Error('No parking lots found. Start the server once to seed lots first.');
  }

  let addedUsers = 0;
  let addedBookings = 0;

  for (const item of SAMPLE_CUSTOMERS) {
    let user = await User.findOne({ email: item.email });
    if (!user) {
      user = await User.create({
        name: item.name,
        email: item.email,
        password: 'Driver@123',
        phone: item.phone,
        role: 'user',
      });
      addedUsers++;
    }

    let vehicle = await Vehicle.findOne({
      user: user._id,
      plateNumber: item.vehicle.plateNumber,
    });
    if (!vehicle) {
      vehicle = await Vehicle.create({
        user: user._id,
        ...item.vehicle,
        isDefault: true,
      });
    }

    const existingBooking = await Reservation.findOne({ user: user._id });
    if (existingBooking) continue;

    const lot = lots[item.booking.lotIndex % lots.length];
    const slot = await ParkingSlot.findOne({
      lot: lot._id,
      category: item.vehicle.category,
      status: 'available',
    });

    if (!slot) continue;

    const createdAt = new Date(Date.now() - item.booking.daysAgo * 24 * 60 * 60 * 1000);
    const startTime = createdAt;
    const endTime = new Date(startTime.getTime() + item.booking.hours * 3600000);
    const hourlyRate = lot.pricing[item.vehicle.category] || 50;
    const totalAmount = hourlyRate * item.booking.hours;
    const bookingCode = generateBookingCode();
    const { qrToken, qrCodeDataUrl } = await generateBookingQR(bookingCode);

    const reservation = await Reservation.create({
      bookingCode,
      user: user._id,
      vehicle: vehicle._id,
      vehicleSnapshot: {
        plateNumber: vehicle.plateNumber,
        make: vehicle.make,
        model: vehicle.model,
        color: vehicle.color,
        category: vehicle.category,
      },
      lot: lot._id,
      slot: slot._id,
      vehicleCategory: item.vehicle.category,
      startTime,
      endTime,
      durationHours: item.booking.hours,
      hourlyRate,
      totalAmount,
      status: item.booking.status,
      paymentStatus: 'paid',
      paymentHistory: [
        {
          transactionId: `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          type: 'initial',
          method: 'upi',
          amount: totalAmount,
          status: 'success',
          timestamp: createdAt,
        },
      ],
      qrToken,
      qrCodeDataUrl,
      cancellationDeadline: new Date(createdAt.getTime() + 5 * 60 * 1000),
      checkInTime: ['checked_in', 'completed'].includes(item.booking.status) ? startTime : null,
      checkOutTime: item.booking.status === 'completed' ? endTime : null,
      createdAt,
      updatedAt: createdAt,
    });

    if (item.booking.status === 'checked_in') {
      slot.status = 'occupied';
      slot.currentReservation = reservation._id;
      await slot.save();
    } else if (item.booking.status === 'confirmed') {
      slot.status = 'reserved';
      slot.currentReservation = reservation._id;
      await slot.save();
    }

    addedBookings++;
  }

  console.log(`Added ${addedUsers} customer(s) and ${addedBookings} reservation(s).`);
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
