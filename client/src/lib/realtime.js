import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { FILE_URL } from './api';

// One shared Socket.IO connection per signed-in session. Pages subscribe with useRealtime(event, handler).
let socket = null; let token = null;

export function connectRealtime() {
  const t = localStorage.getItem('reqora_token');
  if (!t) { disconnectRealtime(); return null; }
  if (socket && token === t) return socket;
  disconnectRealtime();
  token = t;
  socket = io(FILE_URL || undefined, { path: '/socket.io', auth: { token: t }, transports: ['websocket', 'polling'] });
  return socket;
}
export function disconnectRealtime() { if (socket) { socket.disconnect(); socket = null; token = null; } }

export function useRealtime(event, handler, enabled = true) {
  const ref = useRef(handler); ref.current = handler;
  useEffect(() => {
    if (!enabled) return undefined;
    const s = connectRealtime(); if (!s) return undefined;
    const fn = (data) => ref.current(data);
    s.on(event, fn);
    return () => { s.off(event, fn); };
  }, [event, enabled]);
}
