import Vehicle, { VEHICLE_CATEGORIES } from '../models/Vehicle.js';
import Reservation from '../models/Reservation.js';

export const getMyVehicles = async (req, res, next) => {
  try {
    const vehicles = await Vehicle.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
    res.json({
      success: true,
      data: vehicles,
    });
  } catch (error) {
    next(error);
  }
};

export const createVehicle = async (req, res, next) => {
  try {
    const { plateNumber, make, model, color, category, isDefault } = req.body;

    if (!plateNumber || !make || !model) {
      res.status(400);
      throw new Error('Plate number, make, and model are required');
    }

    if (category && !VEHICLE_CATEGORIES.includes(category)) {
      res.status(400);
      throw new Error(`Invalid vehicle category. Allowed: ${VEHICLE_CATEGORIES.join(', ')}`);
    }

    const existingCount = await Vehicle.countDocuments({ user: req.user._id });
    const shouldBeDefault = Boolean(isDefault) || existingCount === 0;

    if (shouldBeDefault) {
      await Vehicle.updateMany({ user: req.user._id }, { $set: { isDefault: false } });
    }

    const vehicle = await Vehicle.create({
      user: req.user._id,
      plateNumber: plateNumber.toUpperCase().trim(),
      make: make.trim(),
      model: model.trim(),
      color: (color || 'Silver').trim(),
      category: category || 'four-wheeler',
      isDefault: shouldBeDefault,
    });

    res.status(201).json({
      success: true,
      message: 'Vehicle added successfully',
      data: vehicle,
    });
  } catch (error) {
    next(error);
  }
};

export const updateVehicle = async (req, res, next) => {
  try {
    const vehicle = await Vehicle.findOne({ _id: req.params.id, user: req.user._id });
    if (!vehicle) {
      res.status(404);
      throw new Error('Vehicle not found');
    }

    const { plateNumber, make, model, color, category, isDefault } = req.body;

    if (category && !VEHICLE_CATEGORIES.includes(category)) {
      res.status(400);
      throw new Error('Invalid vehicle category');
    }

    if (isDefault) {
      await Vehicle.updateMany({ user: req.user._id }, { $set: { isDefault: false } });
      vehicle.isDefault = true;
    } else if (isDefault === false) {
      vehicle.isDefault = false;
    }

    if (plateNumber) vehicle.plateNumber = plateNumber.toUpperCase().trim();
    if (make) vehicle.make = make.trim();
    if (model) vehicle.model = model.trim();
    if (color !== undefined) vehicle.color = color.trim();
    if (category) vehicle.category = category;

    await vehicle.save();

    res.json({
      success: true,
      message: 'Vehicle updated successfully',
      data: vehicle,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteVehicle = async (req, res, next) => {
  try {
    const vehicle = await Vehicle.findOne({ _id: req.params.id, user: req.user._id });
    if (!vehicle) {
      res.status(404);
      throw new Error('Vehicle not found');
    }

    const activeBooking = await Reservation.findOne({
      vehicle: vehicle._id,
      status: { $in: ['confirmed', 'checked_in'] },
    });

    if (activeBooking) {
      res.status(400);
      throw new Error('Cannot delete a vehicle with an active reservation');
    }

    const wasDefault = vehicle.isDefault;
    await vehicle.deleteOne();

    if (wasDefault) {
      const nextVehicle = await Vehicle.findOne({ user: req.user._id }).sort({ createdAt: -1 });
      if (nextVehicle) {
        nextVehicle.isDefault = true;
        await nextVehicle.save();
      }
    }

    res.json({
      success: true,
      message: 'Vehicle deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
