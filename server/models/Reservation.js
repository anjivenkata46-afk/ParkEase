import mongoose from 'mongoose';
import { VEHICLE_CATEGORIES } from './Vehicle.js';

const PaymentRecordSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true },
    type: {
      type: String,
      enum: ['initial', 'extension', 'refund'],
      required: true,
    },
    method: {
      type: String,
      enum: ['card', 'upi', 'wallet', 'refund'],
      default: 'card',
    },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['success', 'refunded'],
      default: 'success',
    },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ReservationSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: false,
      default: null,
    },
    vehicleSnapshot: {
      plateNumber: String,
      make: String,
      model: String,
      color: String,
      category: String,
    },
    lot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkingLot',
      required: true,
      index: true,
    },
    slot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkingSlot',
      required: true,
      index: true,
    },
    vehicleCategory: {
      type: String,
      enum: VEHICLE_CATEGORIES,
      required: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    durationHours: {
      type: Number,
      required: true,
      min: 1,
    },
    hourlyRate: {
      type: Number,
      required: true,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['confirmed', 'checked_in', 'completed', 'cancelled'],
      default: 'confirmed',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'refunded'],
      default: 'paid',
    },
    paymentHistory: {
      type: [PaymentRecordSchema],
      default: [],
    },
    qrToken: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    qrCodeDataUrl: {
      type: String,
      required: true,
    },
    cancellationDeadline: {
      type: Date,
      required: true,
    },
    checkInTime: {
      type: Date,
      default: null,
    },
    checkOutTime: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    extensionCount: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Reservation', ReservationSchema);
