import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { Product, Order, User } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { escapeRegex, wrap } from '../utils/helpers.js';
import { chatReply, validateChat } from '../utils/chatbot.js';

const r = Router();
r.use(protect);
r.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
const limit = rateLimit({
  windowMs: 60_000, limit: 8, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id),
  message: { code: 'AI_RATE_LIMIT', message: 'Too many messages. Please wait a minute and try again.' },
});

// Only public catalogue fields can become product cards. Follow the catalogue's visibility rules.
export async function chatbotProducts(query) {
  const suspended = await User.find({ role: 'seller', status: 'suspended' }).maxTimeMS(1200).distinct('_id');
  const terms = query.split(/\s+/).filter(Boolean).slice(0, 5);
  if (!terms.length) return [];
  const rows = await Product.find({
    status: 'active', approval: { $nin: ['pending', 'rejected'] }, seller: { $nin: suspended },
    $and: terms.map((term) => ({ $or: ['name', 'brand', 'description'].map((field) => ({ [field]: new RegExp(escapeRegex(term), 'i') })) })),
  }).select('name price stock').sort('-createdAt').limit(4).maxTimeMS(1200).lean();
  return rows.map((p) => ({ id: String(p._id), name: p.name, price: p.price, stock: p.stock, link: `/products/${p._id}` }));
}

export function ownOrderFilter(user) {
  // Even admins only see orders they personally participate in through the assistant.
  return { $or: [{ buyer: user._id }, { seller: user._id }] };
}

export async function chatbotOrders(user) {
  const rows = await Order.find(ownOrderFilter(user)).select('orderNumber status paymentStatus total').sort('-createdAt').limit(3).maxTimeMS(1200).lean();
  return rows.map((o) => ({ id: String(o._id), orderNumber: o.orderNumber, status: o.status, paymentStatus: o.paymentStatus, total: o.total, link: `/${user.role}/orders/${o._id}` }));
}

r.post('/chat', limit, wrap(async (req, res) => {
  const input = validateChat(req.body);
  const answer = await chatReply(input, req.user, { products: chatbotProducts, orders: chatbotOrders });
  res.json(answer);
}));

export default r;
