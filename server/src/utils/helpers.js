import { Notification, AuditLog, User } from '../models/index.js';
import { emitTo } from './realtime.js';
import { sendEmail } from './email.js';
import { sendPush } from './push.js';
import { sendSms, SMS_TYPES } from './sms.js';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}
export function required(body, fields) {
  const missing = fields.filter((f) => body[f] === undefined || body[f] === null || String(body[f]).trim() === '');
  if (missing.length) throw new ApiError(400, `Missing required field(s): ${missing.join(', ')}`);
}
export function num(value, name, { min = 0, integer = false } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || (integer && !Number.isInteger(n))) {
    throw new ApiError(400, `${name} must be ${integer ? 'a whole number' : 'a number'} of at least ${min}`);
  }
  return n;
}
export function paging(query, defLimit = 12) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || defLimit));
  return { page, limit, skip: (page - 1) * limit };
}
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Notification type -> preference category (see User.notifyPrefs). Types not listed are always delivered.
export const NOTIFY_CATEGORY = {
  new_request: 'requests', request: 'requests', request_alert: 'requests', request_cancelled: 'requests', escalated: 'requests', sourcing_request: 'requests',
  new_offer: 'offers', offer_accepted: 'offers', offer_rejected: 'offers', sourcing_offer: 'offers', sourcing_accepted: 'offers', sourcing_rejected: 'offers', sourcing_update: 'offers',
  order_update: 'orders', payment_update: 'orders', new_order: 'orders', dispute: 'orders', review: 'orders', payout: 'orders',
  message: 'messages',
};
export async function notify(user, type, message, link) {
  try {
    const cat = NOTIFY_CATEGORY[type];
    const u = await User.findById(user).select('notifyPrefs email phone').lean();
    if (cat && u?.notifyPrefs?.[cat] === false) return;
    const n = await Notification.create({ user, type, message, link });
    emitTo(user, 'notification', { _id: n._id, type, message, link });
    // Other channels run in the background and never block or fail the request.
    // Email copy (admin set up email, user did not turn it off). Chat messages stay in-app (and push) only.
    if (type !== 'message' && u?.email && u.notifyPrefs?.email !== false) sendEmail(u.email, `REQORA: ${message.slice(0, 90)}`, message, link).catch(() => {});
    // Browser push to the user's devices that turned it on.
    if (u?.notifyPrefs?.push !== false) sendPush(user, message, link).catch(() => {});
    // SMS only for orders and payments, and only when the user opted in.
    if (SMS_TYPES.includes(type) && u?.phone && u.notifyPrefs?.sms === true) sendSms(u.phone, `REQORA: ${message}`).catch(() => {});
  } catch (e) { console.error('notify failed', e.message); }
}
export async function audit(actor, action, target, meta) {
  try { await AuditLog.create({ actor, action, target, meta }); } catch (e) { console.error('audit failed', e.message); }
}
export const pushHistory = (doc, status, by, note) => doc.statusHistory.push({ status, by, note, at: new Date() });
