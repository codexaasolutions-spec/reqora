import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../lib/api';
import { disconnectRealtime } from '../lib/realtime';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('reqora_token'));

  useEffect(() => {
    if (!localStorage.getItem('reqora_token')) return;
    api.get('/auth/me').then((r) => setUser(r.data.user)).catch(() => localStorage.removeItem('reqora_token')).finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('reqora_token', data.token); setUser(data.user); return data.user;
  }, []);
  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('reqora_token', data.token); setUser(data.user); return data.user;
  }, []);
  const logout = useCallback(() => { localStorage.removeItem('reqora_token'); disconnectRealtime(); setUser(null); }, []);

  return <Ctx.Provider value={{ user, setUser, loading, login, register, logout }}>{children}</Ctx.Provider>;
}
