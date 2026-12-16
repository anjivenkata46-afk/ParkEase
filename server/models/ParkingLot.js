import mongoose from 'mongoose';

const ParkingLotSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Parking lot name is required'],
      trim: true,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: [true, 'Coordinates [lng, lat] are required'],
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Coordinates must be [longitude, latitude] within valid bounds',
        },
      },
    },
    pricing: {
      'two-wheeler': { type: Number, required: true, min: 0, default: 20 },
      'four-wheeler': { type: Number, required: true, min: 0, default: 50 },
      ev: { type: Number, required: true, min: 0, default: 70 },
      valet: { type: Number, required: true, min: 0, default: 120 },
    },
    amenities: {
      type: [String],
      default: ['24/7 Access', 'CCTV Surveillance'],
    },
    operatingHours: {
      type: String,
      default: '24/7',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

ParkingLotSchema.index({ location: '2dsphere' });
ParkingLotSchema.index({ name: 'text', address: 'text', city: 'text' });

export default mongoose.model('ParkingLot', ParkingLotSchema);
