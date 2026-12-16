import express from 'express';
import {
  createReservation,
  adminGenerateCheckInQR,
  getMyReservations,
  getReservationById,
  cancelReservation,
  extendReservation,
  verifyQRCodeGate,
  getAllReservationsAdmin,
} from '../controllers/reservationController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/', createReservation);
router.post('/admin-qr', authorize('admin'), adminGenerateCheckInQR);
router.get('/my', getMyReservations);
router.post('/verify-qr', authorize('admin'), verifyQRCodeGate);
router.get('/', authorize('admin'), getAllReservationsAdmin);

router.get('/:id', getReservationById);
router.post('/:id/cancel', cancelReservation);
router.post('/:id/extend', extendReservation);

export default router;
