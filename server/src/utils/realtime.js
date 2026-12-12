import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

// Socket.IO for instant chat messages and notification badges. Each signed-in user joins a private room
// "user:<id>"; the API emits to that room. Clients fall back to polling if the socket cannot connect.
let io = null;

export function initRealtime(server) {
  io = new Server(server, { cors: { origin: env.clientOrigin.split(','), credentials: true }, path: '/socket.io' });
  io.use(async (socket, next) => {
    try {
      const { id } = jwt.verify(socket.handshake.auth?.token || '', env.jwtSecret);
      const user = await User.findById(id).select('status').lean();
      if (!user || user.status === 'suspended') return next(new Error('unauthorized'));
      socket.data.userId = String(id);
      next();
    } catch { next(new Error('unauthorized')); }
  });
  io.on('connection', (socket) => socket.join(`user:${socket.data.userId}`));
  return io;
}

export function emitTo(userId, event, data) {
  if (io && userId) io.to(`user:${String(userId?._id || userId)}`).emit(event, data);
}
