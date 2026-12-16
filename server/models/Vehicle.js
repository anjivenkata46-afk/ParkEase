import mongoose from 'mongoose';

export const VEHICLE_CATEGORIES = ['two-wheeler', 'four-wheeler', 'ev', 'valet'];

const VehicleSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    plateNumber: {
      type: String,
      required: [true, 'License plate number is required'],
      trim: true,
      uppercase: true,
    },
    make: {
      type: String,
      required: [true, 'Vehicle make is required'],
      trim: true,
    },
    model: {
      type: String,
      required: [true, 'Vehicle model is required'],
      trim: true,
    },
    color: {
      type: String,
      trim: true,
      default: 'Silver',
    },
    category: {
      type: String,
      enum: VEHICLE_CATEGORIES,
      required: [true, 'Vehicle category is required'],
      default: 'four-wheeler',
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

VehicleSchema.index({ user: 1, plateNumber: 1 }, { unique: true });

export default mongoose.model('Vehicle', VehicleSchema);
