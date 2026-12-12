import { Router } from 'express';
import { Notification, BuyerRequest, Offer, SourcingOffer, Order, Product, User } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { wrap } from '../utils/helpers.js';
import { getSettings } from '../utils/settings.js';

export const notifications = Router();
notifications.use(protect);
notifications.get('/', wrap(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort('-createdAt').limit(50).lean(),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ items, unread });
}));
notifications.post('/read-all', wrap(async (req, res) => { await Notification.updateMany({ user: req.user._id, read: false }, { read: true }); res.json({ ok: true }); }));
notifications.post('/:id/read', wrap(async (req, res) => { await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true }); res.json({ ok: true }); }));

export const dashboard = Router();
dashboard.use(protect);
const count = (M, f) => M.countDocuments(f);

dashboard.get('/', wrap(async (req, res) => {
  const u = req.user._id;
  let stats = {}; let recent = [];
  if (req.user.role === 'buyer') {
    const [total, active, withOffers, activeOrders, completedOrders] = await Promise.all([
      count(BuyerRequest, { buyer: u }),
      count(BuyerRequest, { buyer: u, status: { $in: ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'] } }),
      count(BuyerRequest, { buyer: u, status: { $in: ['offers_received'] } }),
      count(Order, { buyer: u, status: { $nin: ['completed', 'cancelled'] } }),
      count(Order, { buyer: u, status: 'completed' }),
    ]);
    stats = { totalRequests: total, activeRequests: active, awaitingDecision: withOffers, activeOrders, completedOrders };
    recent = await BuyerRequest.find({ buyer: u }).sort('-updatedAt').limit(5).select('title status updatedAt').lean();
  } else if (req.user.role === 'seller') {
    const [products, lowStock, offers, accepted, pendingOffers, openOrders, completed, openRequests, revenue] = await Promise.all([
      count(Product, { seller: u, status: 'active' }),
      Product.find({ seller: u, status: 'active', $expr: { $lte: ['$stock', '$lowStockThreshold'] } }).select('name stock').limit(10).lean(),
      count(Offer, { seller: u }), count(Offer, { seller: u, status: 'accepted' }), count(Offer, { seller: u, status: 'pending' }),
      count(Order, { seller: u, status: { $nin: ['completed', 'cancelled', 'delivered'] } }),
      count(Order, { seller: u, status: 'completed' }),
      count(BuyerRequest, { status: { $in: ['open', 'offers_received'] } }),
      Order.aggregate([{ $match: { seller: u, status: { $ne: 'cancelled' }, paymentStatus: 'paid' } }, { $group: { _id: null, t: { $sum: '$total' } } }]),
    ]);
    stats = { activeProducts: products, lowStock, totalOffers: offers, acceptedOffers: accepted, pendingOffers, activeOrders: openOrders, completedOrders: completed, openRequests, paidRevenue: revenue[0]?.t || 0,
      acceptanceRate: offers ? Math.round((accepted / offers) * 100) : null };
    recent = await Order.find({ seller: u }).sort('-createdAt').limit(5).select('orderNumber status total createdAt').lean();
  } else if (req.user.role === 'supplier') {
    const [available, active, accepted, delivered] = await Promise.all([
      count(BuyerRequest, { status: { $in: ['supplier_sourcing', 'supplier_offers_received'] } }),
      count(SourcingOffer, { supplier: u, status: 'pending' }), count(SourcingOffer, { supplier: u, status: 'accepted' }),
      count(SourcingOffer, { supplier: u, status: 'accepted', fulfillment: 'delivered' }),
    ]);
    stats = { availableRequests: available, pendingOffers: active, acceptedOffers: accepted, pendingFulfillment: accepted - delivered, completed: delivered };
    recent = await SourcingOffer.find({ supplier: u }).sort('-createdAt').limit(5).populate('request', 'title').lean();
  } else {
    const [users, buyers, sellers, suppliers, products, requests, activeRequests, offers, activeOrders, completedOrders, pendingUsers, gmv] = await Promise.all([
      count(User, {}), count(User, { role: 'buyer' }), count(User, { role: 'seller' }), count(User, { role: 'supplier' }),
      count(Product, {}), count(BuyerRequest, {}), count(BuyerRequest, { status: { $in: ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'] } }),
      count(Offer, {}), count(Order, { status: { $nin: ['completed', 'cancelled'] } }), count(Order, { status: 'completed' }), count(User, { status: 'pending' }),
      Order.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $group: { _id: null, t: { $sum: '$total' } } }]),
    ]);
    stats = { users, buyers, sellers, suppliers, products, requests, activeRequests, offers, activeOrders, completedOrders, pendingVerification: pendingUsers, orderValue: gmv[0]?.t || 0 };
    recent = await BuyerRequest.find().sort('-createdAt').limit(6).select('title status createdAt').lean();
  }
  res.json({ stats, recent });
}));

export const publicRoutes = Router();
publicRoutes.get('/stats', wrap(async (_req, res) => {
  const [requests, sellers, products] = await Promise.all([count(BuyerRequest, {}), count(User, { role: 'seller', status: { $ne: 'suspended' } }), count(Product, { status: 'active' })]);
  res.json({ requests, sellers, products });
}));
// Anonymised community feed for the public site (no buyer identity, no address).
publicRoutes.get('/community-requests', wrap(async (_req, res) => {
  const items = await BuyerRequest.find({ status: { $in: ['open', 'offers_received'] } }).select('title description quantity budget status createdAt category').populate('category', 'name').sort('-createdAt').limit(12).lean();
  res.json({ items });
}));
publicRoutes.get('/settings', wrap(async (_req, res) => { const s = await getSettings(); res.json({ platformName: s.platformName, supportEmail: s.supportEmail }); }));
