import mongoose from 'mongoose';
import { VEHICLE_CATEGORIES } from './Vehicle.js';

export const SLOT_STATUSES = ['available', 'reserved', 'occupied', 'maintenance'];

const ParkingSlotSchema = new mongoose.Schema(
  {
    lot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkingLot',
      required: true,
      index: true,
    },
    slotNumber: {
      type: String,
      required: [true, 'Slot number is required'],
      trim: true,
      uppercase: true,
    },
    floor: {
      type: String,
      trim: true,
      default: 'Level 1',
    },
    zone: {
      type: String,
      trim: true,
      default: 'Zone A',
    },
    category: {
      type: String,
      enum: VEHICLE_CATEGORIES,
      required: true,
      default: 'four-wheeler',
    },
    status: {
      type: String,
      enum: SLOT_STATUSES,
      default: 'available',
      index: true,
    },
    currentReservation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

ParkingSlotSchema.index({ lot: 1, slotNumber: 1 }, { unique: true });

export default mongoose.model('ParkingSlot', ParkingSlotSchema);
