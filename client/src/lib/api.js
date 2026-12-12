import axios from 'axios';

// Production builds call the API on the same origin (the server also serves this app).
export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');
export const FILE_URL = API_URL.replace(/\/api$/, '');

const api = axios.create({ baseURL: API_URL });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('reqora_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use((r) => r, (error) => {
  if (error.response?.status === 401 && localStorage.getItem('reqora_token')) {
    localStorage.removeItem('reqora_token');
    if (!location.pathname.startsWith('/login')) location.assign('/login');
  }
  return Promise.reject(error);
});

export const errMsg = (e) => e?.response?.data?.message || (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Is the API running?' : e?.message || 'Something went wrong');
export const img = (path) => (path ? (path.startsWith('http') ? path : FILE_URL + path) : null);
export const money = (n) => (n === undefined || n === null ? '-' : 'Rs ' + Number(n).toLocaleString('en-PK'));
export const dateFmt = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
export const label = (s) => (s ? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '');
export default api;
