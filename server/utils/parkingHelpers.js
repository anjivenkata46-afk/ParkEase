import crypto from 'crypto';
import QRCode from 'qrcode';
import mongoose from 'mongoose';
import ParkingSlot from '../models/ParkingSlot.js';
import { VEHICLE_CATEGORIES } from '../models/Vehicle.js';

export const haversineDistanceKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
};

export const generateBookingCode = () => {
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PK-${random}`;
};

export const generateBookingQR = async (bookingCode) => {
  const secret = process.env.JWT_SECRET || 'parkease_qr_secret';
  const sig = crypto.createHmac('sha256', secret).update(bookingCode).digest('hex').slice(0, 12).toUpperCase();
  const qrToken = `PARKEASE:${bookingCode}:${sig}`;
  const qrCodeDataUrl = await QRCode.toDataURL(qrToken, {
    width: 300,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
  return { qrToken, qrCodeDataUrl };
};

export const getLotAvailabilityMap = async (lotIds = null) => {
  const matchStage = lotIds
    ? { lot: { $in: lotIds.map((id) => new mongoose.Types.ObjectId(id)) } }
    : {};

  const rows = await ParkingSlot.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: {
          lot: '$lot',
          category: '$category',
          status: '$status',
        },
        count: { $sum: 1 },
      },
    },
  ]);

  const map = {};

  const ensureLot = (lotId) => {
    if (!map[lotId]) {
      const byCategory = {};
      for (const cat of VEHICLE_CATEGORIES) {
        byCategory[cat] = { total: 0, available: 0, reserved: 0, occupied: 0, maintenance: 0 };
      }
      map[lotId] = {
        totalSlots: 0,
        availableSlots: 0,
        reservedSlots: 0,
        occupiedSlots: 0,
        maintenanceSlots: 0,
        byCategory,
      };
    }
    return map[lotId];
  };

  for (const row of rows) {
    const lotId = String(row._id.lot);
    const { category, status } = row._id;
    const count = row.count;
    const entry = ensureLot(lotId);

    entry.totalSlots += count;
    if (status === 'available') entry.availableSlots += count;
    if (status === 'reserved') entry.reservedSlots += count;
    if (status === 'occupied') entry.occupiedSlots += count;
    if (status === 'maintenance') entry.maintenanceSlots += count;

    if (entry.byCategory[category]) {
      entry.byCategory[category].total += count;
      entry.byCategory[category][status] += count;
    }
  }

  return map;
};

export const getSingleLotAvailability = async (lotId) => {
  const map = await getLotAvailabilityMap([lotId]);
  if (map[String(lotId)]) return map[String(lotId)];

  const byCategory = {};
  for (const cat of VEHICLE_CATEGORIES) {
    byCategory[cat] = { total: 0, available: 0, reserved: 0, occupied: 0, maintenance: 0 };
  }
  return {
    totalSlots: 0,
    availableSlots: 0,
    reservedSlots: 0,
    occupiedSlots: 0,
    maintenanceSlots: 0,
    byCategory,
  };
};
