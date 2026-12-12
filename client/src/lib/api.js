import axios from 'axios';

// Production builds call the API on the same origin (the server also serves this app).
export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');
export const FILE_URL = API_URL.replace(/\/api$/, '');

const api = axios.create({ baseURL: API_URL });

// In-flight request tracking for the top progress bar. Requests made with { silent: true } (background polling) are ignored.
let inflight = 0; const listeners = new Set();
const bump = (d) => { const was = inflight > 0; inflight = Math.max(0, inflight + d); if (was !== inflight > 0) listeners.forEach((fn) => fn(inflight > 0)); };
export const onApiActivity = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const settle = (config) => { if (config && !config.silent && config._tracked) { config._tracked = false; bump(-1); } };

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('reqora_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (!config.silent) { config._tracked = true; bump(1); }
  return config;
});
api.interceptors.response.use((r) => { settle(r.config); return r; }, (error) => {
  settle(error.config);
  if (error.response?.status === 401 && localStorage.getItem('reqora_token')) {
    localStorage.removeItem('reqora_token');
    if (!location.pathname.startsWith('/login')) location.assign('/login');
  }
  return Promise.reject(error);
});

export const errMsg = (e) => e?.response?.data?.message || (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Is the API running?' : e?.message || 'Something went wrong');
// Images are served from Cloudinary's CDN. Bundled demo photos map to their Cloudinary copies, and
// Cloudinary links get automatic format/quality and a size cap so pages download far less.
export const CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'd3hsquea';
const cdn = (url, w, ratio) => url.replace(/\/image\/upload\/(?!(?:[a-z]_[^/]*,?)+\/)/, `/image/upload/f_auto,q_auto,${ratio ? `c_fill,g_auto,ar_${ratio}` : 'c_limit'},w_${w}/`);
export const demoPhoto = (name, w = 1000) => cdn(`https://res.cloudinary.com/${CLOUD}/image/upload/reqora/demo/${name}.jpg`, w);
// ratio (e.g. '4:5') smart-crops Cloudinary photos so every tile has the same shape.
export const img = (path, w = 1000, ratio) => {
  if (!path) return null;
  const demo = path.match(/^\/uploads\/demo\/([\w-]+)\.jpg$/);
  if (demo) return cdn(`https://res.cloudinary.com/${CLOUD}/image/upload/reqora/demo/${demo[1]}.jpg`, w, ratio);
  if (path.startsWith('http')) return path.includes('res.cloudinary.com') ? cdn(path, w, ratio) : path;
  return FILE_URL + path;
};
export const money = (n) => (n === undefined || n === null ? '-' : 'Rs ' + Number(n).toLocaleString('en-PK'));
export const dateFmt = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
// Buyer budget as a range: "Rs 50,000 – Rs 80,000", "Up to Rs 80,000" or "Open".
export const budgetRange = (r) => (r?.minBudget && r?.budget ? `${money(r.minBudget)} – ${money(r.budget)}` : r?.budget ? `Up to ${money(r.budget)}` : r?.minBudget ? `From ${money(r.minBudget)}` : 'Open');
export const label = (s) => (s ? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '');
export default api;
