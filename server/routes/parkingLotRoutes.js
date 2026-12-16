import express from 'express';
import {
  getParkingLots,
  getParkingLotById,
  createParkingLot,
  updateParkingLot,
  deleteParkingLot,
  addSlotsToLot,
  updateSlotStatus,
  deleteSlot,
} from '../controllers/parkingLotController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', getParkingLots);
router.get('/:id', getParkingLotById);

router.post('/', protect, authorize('admin'), createParkingLot);
router.put('/:id', protect, authorize('admin'), updateParkingLot);
router.delete('/:id', protect, authorize('admin'), deleteParkingLot);

router.post('/:id/slots', protect, authorize('admin'), addSlotsToLot);
router.patch('/:id/slots/:slotId', protect, authorize('admin'), updateSlotStatus);
router.delete('/:id/slots/:slotId', protect, authorize('admin'), deleteSlot);

export default router;
