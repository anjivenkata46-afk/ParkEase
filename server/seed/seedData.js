import crypto from 'crypto';
import User from '../models/User.js';
import Vehicle from '../models/Vehicle.js';
import ParkingLot from '../models/ParkingLot.js';
import ParkingSlot from '../models/ParkingSlot.js';
import Reservation from '../models/Reservation.js';
import { generateBookingCode, generateBookingQR } from '../utils/parkingHelpers.js';

const LOT_SEEDS = [
  {
    name: 'MG Road Metro Plaza',
    address: '42 Mahatma Gandhi Road, Ashok Nagar',
    city: 'Bengaluru',
    description: 'Multi-level smart parking adjacent to MG Road Metro Station with fast EV DC chargers and 24/7 ANPR security.',
    coordinates: [77.6066, 12.9756],
    pricing: { 'two-wheeler': 25, 'four-wheeler': 60, ev: 80, valet: 140 },
    amenities: ['EV Fast Charging', '24/7 Security', 'CCTV', 'Metro Access', 'Covered'],
    operatingHours: '24/7',
  },
  {
    name: 'Cubbon Park Central Deck',
    address: '14 Kasturba Road, Near Queen Statue',
    city: 'Bengaluru',
    description: 'Automated basement parking facility near Cubbon Park and Chinnaswamy Stadium.',
    coordinates: [77.5929, 12.9763],
    pricing: { 'two-wheeler': 20, 'four-wheeler': 50, ev: 70, valet: 120 },
    amenities: ['Covered', 'CCTV', 'Wheelchair Access', '24/7 Security'],
    operatingHours: '05:00 AM - 11:30 PM',
  },
  {
    name: 'UB City Executive Valet',
    address: '24 Vittal Mallya Road, Lavelle District',
    city: 'Bengaluru',
    description: 'Premium valet and EV charging bays right beneath UB City luxury concourse.',
    coordinates: [77.5959, 12.9718],
    pricing: { 'two-wheeler': 30, 'four-wheeler': 80, ev: 100, valet: 180 },
    amenities: ['Valet Service', 'EV Fast Charging', 'Car Wash', 'CCTV', 'Covered'],
    operatingHours: '24/7',
  },
  {
    name: 'Indiranagar 100ft Tech Park',
    address: '718 100 Feet Road, HAL 2nd Stage',
    city: 'Bengaluru',
    description: 'High-capacity parking deck serving Indiranagar dining, retail, and co-working hubs.',
    coordinates: [77.6408, 12.9784],
    pricing: { 'two-wheeler': 20, 'four-wheeler': 55, ev: 75, valet: 130 },
    amenities: ['EV Charging', '24/7 Access', 'CCTV', 'Restrooms'],
    operatingHours: '24/7',
  },
  {
    name: 'Koramangala Nexus Hub',
    address: '80 Feet Road, Koramangala 4th Block',
    city: 'Bengaluru',
    description: 'Well-lit covered parking structure with dedicated two-wheeler & EV charging zones.',
    coordinates: [77.6112, 12.9345],
    pricing: { 'two-wheeler': 15, 'four-wheeler': 45, ev: 65, valet: 110 },
    amenities: ['Covered', 'EV Charging', 'CCTV', '24/7 Security'],
    operatingHours: '06:00 AM - 12:00 AM',
  },
  {
    name: 'Whitefield ITPL Smart Deck',
    address: 'ITPL Main Road, Pattandur Agrahara',
    city: 'Bengaluru',
    description: 'Enterprise commuter parking deck with solar canopies and high-speed EV bays.',
    coordinates: [77.7361, 12.9855],
    pricing: { 'two-wheeler': 15, 'four-wheeler': 40, ev: 60, valet: 100 },
    amenities: ['Solar Covered', 'EV Fast Charging', '24/7 Security', 'Shuttle'],
    operatingHours: '24/7',
  },
];

const createSlotsForLot = async (lotId) => {
  const layout = [
    { category: 'two-wheeler', prefix: 'TW', count: 4, floor: 'Ground', zone: 'Zone A' },
    { category: 'four-wheeler', prefix: 'FW', count: 6, floor: 'Level 1', zone: 'Zone B' },
    { category: 'ev', prefix: 'EV', count: 3, floor: 'Level 1', zone: 'EV Bay' },
    { category: 'valet', prefix: 'VL', count: 2, floor: 'VIP Deck', zone: 'Valet' },
  ];

  const docs = [];
  for (const group of layout) {
    for (let i = 1; i <= group.count; i++) {
      docs.push({
        lot: lotId,
        slotNumber: `${group.prefix}-${String(i).padStart(2, '0')}`,
        floor: group.floor,
        zone: group.zone,
        category: group.category,
        status: 'available',
      });
    }
  }
  return ParkingSlot.insertMany(docs);
};

export const seedDatabaseIfEmpty = async () => {
  const [userCount, lotCount] = await Promise.all([
    User.countDocuments(),
    ParkingLot.countDocuments(),
  ]);

  if (process.env.NODE_ENV === 'production') {
    if (userCount > 0 || lotCount > 0) {
      return false;
    }

    const adminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
    if (!adminEmail || !adminPassword) {
      throw new Error('INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD are required to seed production data.');
    }

    console.log('Seeding production database...');
    const admin = await User.create({
      name: process.env.INITIAL_ADMIN_NAME || 'ParkEase Administrator',
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
    });

    for (const seed of LOT_SEEDS) {
      const lot = await ParkingLot.create({
        name: seed.name,
        address: seed.address,
        city: seed.city,
        description: seed.description,
        location: { type: 'Point', coordinates: seed.coordinates },
        pricing: seed.pricing,
        amenities: seed.amenities,
        operatingHours: seed.operatingHours,
        createdBy: admin._id,
      });
      await createSlotsForLot(lot._id);
    }

    console.log('Production database seeded with an administrator, 6 lots, and 90 slots.');
    return true;
  }

  if (userCount > 0 && lotCount > 0) {
    return false;
  }

  console.log('Seeding ParkEase initial database...');

  const admin = await User.create({
    name: 'Aarav Mehta',
    email: 'admin@parkease.com',
    password: 'Admin@123',
    phone: '+91 98450 11223',
    role: 'admin',
  });

  const driver = await User.create({
    name: 'Rohan Sharma',
    email: 'driver@parkease.com',
    password: 'Driver@123',
    phone: '+91 98801 44556',
    role: 'user',
  });

  const driver2 = await User.create({
    name: 'Priya Nair',
    email: 'priya@parkease.com',
    password: 'Driver@123',
    phone: '+91 97412 88990',
    role: 'user',
  });

  const driverVehicles = await Vehicle.insertMany([
    {
      user: driver._id,
      plateNumber: 'KA-01-MJ-4821',
      make: 'Hyundai',
      model: 'Creta SX',
      color: 'Titan Grey',
      category: 'four-wheeler',
      isDefault: true,
    },
    {
      user: driver._id,
      plateNumber: 'KA-05-EV-9012',
      make: 'Tata',
      model: 'Nexon EV Max',
      color: 'Intensi Teal',
      category: 'ev',
      isDefault: false,
    },
    {
      user: driver._id,
      plateNumber: 'KA-03-TW-1190',
      make: 'Ather',
      model: '450X',
      color: 'Space Grey',
      category: 'two-wheeler',
      isDefault: false,
    },
  ]);

  const priyaVehicle = await Vehicle.create({
    user: driver2._id,
    plateNumber: 'KA-02-AB-7744',
    make: 'Honda',
    model: 'City ZX',
    color: 'Pearl White',
    category: 'four-wheeler',
    isDefault: true,
  });

  const lotsAndSlots = [];
  for (const seed of LOT_SEEDS) {
    const lot = await ParkingLot.create({
      name: seed.name,
      address: seed.address,
      city: seed.city,
      description: seed.description,
      location: { type: 'Point', coordinates: seed.coordinates },
      pricing: seed.pricing,
      amenities: seed.amenities,
      operatingHours: seed.operatingHours,
      createdBy: admin._id,
    });
    const slots = await createSlotsForLot(lot._id);
    lotsAndSlots.push({ lot, slots });
  }

  // Create historical completed bookings across last 6 days for rich Analytics charts
  const now = Date.now();
  const sampleHistory = [
    { daysAgo: 5, lotIdx: 0, cat: 'four-wheeler', hours: 3, status: 'completed', owner: driver, veh: driverVehicles[0] },
    { daysAgo: 4, lotIdx: 1, cat: 'ev', hours: 4, status: 'completed', owner: driver, veh: driverVehicles[1] },
    { daysAgo: 3, lotIdx: 2, cat: 'valet', hours: 2, status: 'completed', owner: driver2, veh: priyaVehicle },
    { daysAgo: 2, lotIdx: 0, cat: 'two-wheeler', hours: 5, status: 'completed', owner: driver, veh: driverVehicles[2] },
    { daysAgo: 2, lotIdx: 3, cat: 'four-wheeler', hours: 3, status: 'completed', owner: driver2, veh: priyaVehicle },
    { daysAgo: 1, lotIdx: 4, cat: 'four-wheeler', hours: 2, status: 'completed', owner: driver, veh: driverVehicles[0] },
    { daysAgo: 1, lotIdx: 2, cat: 'ev', hours: 6, status: 'completed', owner: driver, veh: driverVehicles[1] },
    { daysAgo: 0, lotIdx: 0, cat: 'four-wheeler', hours: 3, status: 'checked_in', owner: driver, veh: driverVehicles[0] },
    { daysAgo: 0, lotIdx: 3, cat: 'four-wheeler', hours: 2, status: 'confirmed', owner: driver2, veh: priyaVehicle },
  ];

  for (let i = 0; i < sampleHistory.length; i++) {
    const item = sampleHistory[i];
    const { lot, slots } = lotsAndSlots[item.lotIdx];
    const slot = slots.find(
      (s) => s.category === item.cat && s.status === 'available'
    );
    if (!slot) continue;

    const createdAt = new Date(now - item.daysAgo * 24 * 60 * 60 * 1000 - i * 3600000);
    const startTime = createdAt;
    const endTime = new Date(startTime.getTime() + item.hours * 3600000);
    const hourlyRate = lot.pricing[item.cat];
    const totalAmount = hourlyRate * item.hours;
    const bookingCode = generateBookingCode();
    const { qrToken, qrCodeDataUrl } = await generateBookingQR(bookingCode);

    const reservation = await Reservation.create({
      bookingCode,
      user: item.owner._id,
      vehicle: item.veh._id,
      vehicleSnapshot: {
        plateNumber: item.veh.plateNumber,
        make: item.veh.make,
        model: item.veh.model,
        color: item.veh.color,
        category: item.veh.category,
      },
      lot: lot._id,
      slot: slot._id,
      vehicleCategory: item.cat,
      startTime,
      endTime,
      durationHours: item.hours,
      hourlyRate,
      totalAmount,
      status: item.status,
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
      checkInTime: item.status === 'checked_in' || item.status === 'completed' ? startTime : null,
      checkOutTime: item.status === 'completed' ? endTime : null,
      createdAt,
      updatedAt: createdAt,
    });

    if (item.status === 'checked_in') {
      slot.status = 'occupied';
      slot.currentReservation = reservation._id;
      await slot.save();
    } else if (item.status === 'confirmed') {
      slot.status = 'reserved';
      slot.currentReservation = reservation._id;
      await slot.save();
    }
  }

  // Mark one slot as maintenance for realism
  const firstLotSlots = lotsAndSlots[0].slots;
  const maintSlot = firstLotSlots[firstLotSlots.length - 1];
  if (maintSlot && maintSlot.status === 'available') {
    maintSlot.status = 'maintenance';
    await maintSlot.save();
  }

  console.log('ParkEase database seeded with 6 lots, 90 slots, demo accounts, and bookings.');
  return true;
};
