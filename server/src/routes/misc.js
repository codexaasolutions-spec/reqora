import { Router } from 'express';
import { Notification, BuyerRequest, Offer, SourcingOffer, Order, Product, User, Dispute, Report, Payout, Category } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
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
      count(Order, { buyer: u, status: { $nin: ['completed', 'cancelled', 'returned'] } }),
      count(Order, { buyer: u, status: 'completed' }),
    ]);
    stats = { totalRequests: total, activeRequests: active, awaitingDecision: withOffers, activeOrders, completedOrders };
    recent = await BuyerRequest.find({ buyer: u }).sort('-updatedAt').limit(5).select('title status updatedAt').lean();
  } else if (req.user.role === 'seller') {
    const [products, lowStock, offers, accepted, pendingOffers, openOrders, completed, openRequests, revenue] = await Promise.all([
      count(Product, { seller: u, status: 'active' }),
      Product.find({ seller: u, status: 'active', $expr: { $lte: ['$stock', '$lowStockThreshold'] } }).select('name stock').limit(10).lean(),
      count(Offer, { seller: u }), count(Offer, { seller: u, status: 'accepted' }), count(Offer, { seller: u, status: 'pending' }),
      count(Order, { seller: u, status: { $nin: ['completed', 'cancelled', 'returned', 'delivered'] } }),
      count(Order, { seller: u, status: 'completed' }),
      count(BuyerRequest, { status: { $in: ['open', 'offers_received'] } }),
      Order.aggregate([{ $match: { seller: u, status: { $ne: 'cancelled' }, paymentStatus: 'paid' } }, { $group: { _id: null, t: { $sum: '$total' } } }]),
    ]);
    stats = { activeProducts: products, lowStock, totalOffers: offers, acceptedOffers: accepted, pendingOffers, activeOrders: openOrders, completedOrders: completed, openRequests, paidRevenue: revenue[0]?.t || 0,
      acceptanceRate: offers ? Math.round((accepted / offers) * 100) : null };
    recent = await Order.find({ seller: u }).sort('-createdAt').limit(5).select('orderNumber status total createdAt').lean();
  } else if (req.user.role === 'supplier') {
    const [available, active, accepted, delivered, orders] = await Promise.all([
      count(BuyerRequest, { status: { $in: ['supplier_sourcing', 'supplier_offers_received'] }, declinedBy: { $ne: u } }),
      count(SourcingOffer, { supplier: u, status: 'pending' }), count(SourcingOffer, { supplier: u, status: 'accepted' }),
      count(SourcingOffer, { supplier: u, status: 'accepted', fulfillment: 'delivered' }),
      count(Order, { seller: u, status: { $nin: ['completed', 'cancelled', 'returned'] } }),
    ]);
    stats = { availableRequests: available, pendingOffers: active, acceptedOffers: accepted, pendingFulfillment: accepted - delivered, completed: delivered, activeOrders: orders };
    recent = await SourcingOffer.find({ supplier: u }).sort('-createdAt').limit(5).populate('request', 'title').lean();
  } else {
    const [users, buyers, sellers, suppliers, products, requests, activeRequests, offers, activeOrders, completedOrders, pendingUsers, gmv] = await Promise.all([
      count(User, {}), count(User, { role: 'buyer' }), count(User, { role: 'seller' }), count(User, { role: 'supplier' }),
      count(Product, {}), count(BuyerRequest, {}), count(BuyerRequest, { status: { $in: ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'] } }),
      count(Offer, {}), count(Order, { status: { $nin: ['completed', 'cancelled', 'returned'] } }), count(Order, { status: 'completed' }), count(User, { status: 'pending' }),
      Order.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $group: { _id: null, t: { $sum: '$total' } } }]),
    ]);
    const [pendingApprovals, openDisputes, openFlags, fulfilled, verifiedSellers, verifiedSuppliers, commission, pendingPayouts, months] = await Promise.all([
      count(Product, { approval: 'pending' }), count(Dispute, { status: { $in: ['open', 'under_review'] } }), count(Report, { status: 'open' }),
      count(BuyerRequest, { status: 'completed' }), count(User, { role: 'seller', status: 'active' }), count(User, { role: 'supplier', status: 'active' }),
      Order.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: null, t: { $sum: { $ifNull: ['$commission', 0] } } } }]),
      count(Payout, { status: 'requested' }), monthly(),
    ]);
    stats = { users, buyers, sellers, suppliers, products, requests, activeRequests, offers, activeOrders, completedOrders, pendingVerification: pendingUsers, orderValue: gmv[0]?.t || 0,
      pendingApprovals, openDisputes, openFlags, fulfilledRequests: fulfilled, verifiedSellers, verifiedSuppliers, platformRevenue: commission[0]?.t || 0, pendingPayouts, months };
    recent = await BuyerRequest.find().sort('-createdAt').limit(6).select('title status createdAt').lean();
  }
  res.json({ stats, recent });
}));

// Requests and orders per month for the last six months (admin trends).
async function monthly() {
  const start = new Date(); start.setMonth(start.getMonth() - 5, 1); start.setHours(0, 0, 0, 0);
  const by = (M) => M.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, n: { $sum: 1 } } }]);
  const [reqs, ords] = await Promise.all([by(BuyerRequest), by(Order)]);
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(start); d.setMonth(start.getMonth() + i);
    const key = d.toISOString().slice(0, 7);
    return { month: d.toLocaleString('en-GB', { month: 'short' }), requests: reqs.find((x) => x._id === key)?.n || 0, orders: ords.find((x) => x._id === key)?.n || 0 };
  });
}

// Seller analytics: sales trend, order mix, best sellers and demand in the seller's categories.
dashboard.get('/insights', allow('seller'), wrap(async (req, res) => {
  const u = req.user._id;
  const start = new Date(); start.setMonth(start.getMonth() - 5, 1); start.setHours(0, 0, 0, 0);
  const since30 = new Date(Date.now() - 30 * 86400000);
  const myCats = await Product.find({ seller: u, status: 'active' }).distinct('category');
  const [sales, mix, top, demand, matching, totals] = await Promise.all([
    Order.aggregate([{ $match: { seller: u, status: { $ne: 'cancelled' }, createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, total: { $sum: '$total' }, n: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { seller: u } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { seller: u, kind: 'product', status: { $ne: 'cancelled' } } }, { $unwind: '$items' }, { $group: { _id: '$items.title', units: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.quantity', '$items.unitPrice'] } } } }, { $sort: { units: -1 } }, { $limit: 5 }]),
    BuyerRequest.aggregate([{ $match: { createdAt: { $gte: since30 } } }, { $group: { _id: '$category', n: { $sum: 1 }, qty: { $sum: '$quantity' } } }, { $sort: { n: -1 } }, { $limit: 6 }]),
    BuyerRequest.find({ status: { $in: ['open', 'offers_received'] }, category: { $in: myCats } }).select('title quantity budget createdAt category').populate('category', 'name').sort('-createdAt').limit(6).lean(),
    Order.aggregate([{ $match: { seller: u, status: { $ne: 'cancelled' } } }, { $group: { _id: null, total: { $sum: '$total' }, n: { $sum: 1 } } }]),
  ]);
  // Trend: same categories, previous 30 days. Forecast: 4-week moving average, only with 8+ weeks of history.
  const since60 = new Date(Date.now() - 60 * 86400000);
  const prev = await BuyerRequest.aggregate([{ $match: { createdAt: { $gte: since60, $lt: since30 }, category: { $in: demand.map((d) => d._id) } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]);
  const WEEK = 7 * 86400000; const now = Date.now();
  const [first, recent] = await Promise.all([
    BuyerRequest.findOne({ category: { $in: myCats } }).sort('createdAt').select('createdAt').lean(),
    BuyerRequest.find({ category: { $in: myCats }, createdAt: { $gte: new Date(now - 12 * WEEK) } }).select('createdAt').limit(5000).lean(),
  ]);
  let forecast = null;
  if (first && now - new Date(first.createdAt).getTime() >= 8 * WEEK) {
    const weeks = Array.from({ length: 12 }, (_, i) => ({ weeksAgo: 11 - i, requests: 0 }));
    recent.forEach((x) => { const ago = Math.floor((now - new Date(x.createdAt).getTime()) / WEEK); if (ago < 12) weeks[11 - ago].requests += 1; });
    forecast = { weeks, nextWeek: Math.round(weeks.slice(-4).reduce((t, w) => t + w.requests, 0) / 4 * 10) / 10, method: '4-week moving average of requests in your categories' };
  }
  const cats = await Category.find({ _id: { $in: demand.map((d) => d._id).filter(Boolean) } }).select('name').lean();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(start); d.setMonth(start.getMonth() + i); const key = d.toISOString().slice(0, 7);
    const row = sales.find((x) => x._id === key);
    return { month: d.toLocaleString('en-GB', { month: 'short' }), total: row?.total || 0, orders: row?.n || 0 };
  });
  res.json({
    months, totalSales: totals[0]?.total || 0, totalOrders: totals[0]?.n || 0,
    mix: mix.map((m) => ({ status: m._id, count: m.n })),
    top: top.map((t) => ({ title: t._id, units: t.units, revenue: t.revenue })),
    demand: demand.map((d) => ({ category: cats.find((c) => String(c._id) === String(d._id))?.name || 'Uncategorised', requests: d.n, previous: prev.find((x) => String(x._id) === String(d._id))?.n || 0, quantity: d.qty, mine: myCats.some((c) => String(c) === String(d._id)) })),
    matching, forecast,
  });
}));

export const publicRoutes = Router();
publicRoutes.get('/stats', wrap(async (_req, res) => {
  const [requests, sellers, products] = await Promise.all([count(BuyerRequest, {}), count(User, { role: 'seller', status: { $ne: 'suspended' } }), count(Product, { status: 'active' })]);
  res.json({ requests, sellers, products });
}));
// Anonymised community feed for the public site (no buyer identity, no address).
publicRoutes.get('/community-requests', wrap(async (_req, res) => {
  const items = await BuyerRequest.find({ status: { $in: ['open', 'offers_received'] } }).select('title description quantity budget minBudget brand condition status createdAt category').populate('category', 'name').sort('-createdAt').limit(12).lean();
  res.json({ items });
}));
publicRoutes.get('/settings', wrap(async (_req, res) => { const s = await getSettings(); res.json({ platformName: s.platformName, supportEmail: s.supportEmail, deliveryFee: s.deliveryFee, paymentMode: s.paymentMode }); }));
