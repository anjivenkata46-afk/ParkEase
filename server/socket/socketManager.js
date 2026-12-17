import { Server } from 'socket.io';

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.NODE_ENV === 'production'
        ? [
            process.env.CLIENT_URL || 'http://localhost:5173',
            'https://anjivenkata46-afk.github.io',
            'http://localhost:5173',
            'http://127.0.0.1:5173',
          ]
        : true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.join('lots:global');

    socket.on('join:lot', (lotId) => {
      if (lotId) socket.join(`lot:${lotId}`);
    });

    socket.on('leave:lot', (lotId) => {
      if (lotId) socket.leave(`lot:${lotId}`);
    });

    socket.on('join:user', (userId) => {
      if (userId) socket.join(`user:${userId}`);
    });

    socket.on('join:admin', () => {
      socket.join('admin');
    });
  });

  return io;
};

export const getIO = () => io;

export const emitSlotUpdate = (lotId, slot) => {
  if (!io) return;
  io.to(`lot:${lotId}`).emit('slot:updated', { lotId: String(lotId), slot });
  io.to('admin').emit('slot:updated', { lotId: String(lotId), slot });
};

export const emitLotAvailability = (lotId, summary) => {
  if (!io) return;
  io.to('lots:global').emit('lot:availabilityUpdated', {
    lotId: String(lotId),
    ...summary,
  });
  io.to(`lot:${lotId}`).emit('lot:availabilityUpdated', {
    lotId: String(lotId),
    ...summary,
  });
};

export const emitReservationUpdate = (userId, reservation) => {
  if (!io) return;
  if (userId) {
    io.to(`user:${userId}`).emit('reservation:updated', reservation);
  }
  io.to('admin').emit('reservation:updated', reservation);
};
