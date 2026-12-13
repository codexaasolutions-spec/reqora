import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { User } from '../models/index.js';
import { protect, signToken } from '../middleware/auth.js';
import { ApiError, wrap, required, pick } from '../utils/helpers.js';
import { getSettings } from '../utils/settings.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Try again in a few minutes.' } });
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const safe = (u) => { const o = u.toObject(); delete o.passwordHash; return o; };

r.post('/register', limiter, wrap(async (req, res) => {
  const { name, email, password, role, phone, businessName, businessDescription, address, city } = req.body;
  required(req.body, ['name', 'email', 'password', 'role']);
  if (!['buyer', 'seller', 'supplier'].includes(role)) throw new ApiError(400, 'Role must be buyer, seller or supplier');
  if (!emailOk(email)) throw new ApiError(400, 'Enter a valid email address');
  if (String(password).length < 8) throw new ApiError(400, 'Password must be at least 8 characters');
  if (role !== 'buyer') required(req.body, ['businessName']);
  if (await User.exists({ email: String(email).toLowerCase() })) throw new ApiError(409, 'An account with this email already exists');
  const settings = await getSettings();
  const status = role !== 'buyer' && settings.requireVerification ? 'pending' : 'active';
  const user = await User.create({
    name, email, phone, role, status, passwordHash: await bcrypt.hash(password, 12),
    businessName, businessDescription, address, city,
  });
  res.status(201).json({ token: signToken(user), user: safe(user) });
}));

r.post('/login', limiter, wrap(async (req, res) => {
  required(req.body, ['email', 'password']);
  const user = await User.findOne({ email: String(req.body.email).toLowerCase() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw new ApiError(401, 'Incorrect email or password');
  if (user.status === 'suspended') throw new ApiError(403, 'This account is suspended. Contact support.');
  res.json({ token: signToken(user), user: safe(user) });
}));

r.get('/me', protect, (req, res) => res.json({ user: safe(req.user) }));

r.patch('/me', protect, wrap(async (req, res) => {
  Object.assign(req.user, pick(req.body, ['name', 'phone', 'businessName', 'businessDescription', 'address', 'city']));
  if (req.body.notifyPrefs && typeof req.body.notifyPrefs === 'object') {
    for (const k of ['requests', 'offers', 'orders', 'messages', 'email', 'push', 'sms']) if (typeof req.body.notifyPrefs[k] === 'boolean') req.user.set(`notifyPrefs.${k}`, req.body.notifyPrefs[k]);
  }
  await req.user.save();
  res.json({ user: safe(req.user) });
}));

r.post('/change-password', protect, limiter, wrap(async (req, res) => {
  required(req.body, ['currentPassword', 'newPassword']);
  if (String(req.body.newPassword).length < 8) throw new ApiError(400, 'New password must be at least 8 characters');
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) throw new ApiError(400, 'Current password is incorrect');
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  await user.save();
  res.json({ message: 'Password updated' });
}));

export default r;
