import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, Conversation } from '../models/index.js';

// Socket.IO for instant chat messages and notification badges. Each signed-in user joins a private room
// "user:<id>"; the API emits to that room. Clients fall back to polling if the socket cannot connect.
let io = null;
// Presence: open socket count per user, and when each user was last connected (kept in memory only).
const sockets = new Map(); const lastSeen = new Map();
export const presenceOf = (userId) => { const id = String(userId?._id || userId); return { online: (sockets.get(id) || 0) > 0, lastSeen: lastSeen.get(id) }; };
async function announce(userId, online) {
  // Only people who share a conversation with this user hear about it.
  const partners = await Conversation.distinct('participants', { participants: userId }).catch(() => []);
  partners.filter((p) => String(p) !== userId).forEach((p) => emitTo(p, 'presence', { user: userId, online, lastSeen: lastSeen.get(userId) }));
}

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
  io.on('connection', (socket) => {
    const id = socket.data.userId;
    socket.join(`user:${id}`);
    const n = (sockets.get(id) || 0) + 1; sockets.set(id, n);
    if (n === 1) announce(id, true);
    socket.on('disconnect', () => {
      const left = (sockets.get(id) || 1) - 1;
      if (left > 0) { sockets.set(id, left); return; }
      sockets.delete(id); lastSeen.set(id, new Date()); announce(id, false);
    });
  });
  return io;
}

export function emitTo(userId, event, data) {
  if (io && userId) io.to(`user:${String(userId?._id || userId)}`).emit(event, data);
}
