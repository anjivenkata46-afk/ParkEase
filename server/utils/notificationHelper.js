import Notification from '../models/Notification.js';
import { getIO } from '../socket/socketManager.js';

export const createAndEmitNotification = async ({
  userId,
  title,
  message,
  type,
  reservationId = null,
}) => {
  if (!userId) return null;

  try {
    const notification = await Notification.create({
      user: userId,
      title,
      message,
      type,
      reservation: reservationId,
    });

    const io = getIO();
    if (io) {
      io.to(`user:${String(userId)}`).emit('notification:new', notification);
    }

    return notification;
  } catch (err) {
    console.error('Notification creation error:', err.message);
    return null;
  }
};
