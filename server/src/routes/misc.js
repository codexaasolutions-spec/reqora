import { Router } from 'express';
import { Notification, BuyerRequest, Offer, SourcingOffer, Order, Product, User, Dispute, Report, Payout, Category, Setting, PushSubscription } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { wrap, ApiError } from '../utils/helpers.js';
import { pushPublicKey } from '../utils/push.js';
import { stripeReady } from '../utils/payments.js';
import { getSettings } from '../utils/settings.js';
import { words } from '../utils/extract.js';
import { aiConfig } from '../utils/ai-settings.js';
import { completeChat, withAITimeout } from '../utils/ai-provider.js';

export const notifications = Router();
notifications.use(protect);
notifications.get('/', wrap(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort('-createdAt').limit(50).lean(),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ items, unread });
}));
// Browser push: the public VAPID key (empty when the admin has not turned push on) and per-device subscriptions.
notifications.get('/push/key', wrap(async (_req, res) => res.json({ publicKey: await pushPublicKey() })));
notifications.post('/push/subscribe', wrap(async (req, res) => {
  const s = req.body?.subscription || {};
  if (!/^https:\/\/\S+$/.test(String(s.endpoint || '')) || !s.keys?.p256dh || !s.keys?.auth) throw new ApiError(400, 'Invalid push subscription');
  await PushSubscription.findOneAndUpdate({ endpoint: s.endpoint }, { user: req.user._id, endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) } }, { upsert: true });
  res.json({ ok: true });
}));
notifications.post('/push/unsubscribe', wrap(async (req, res) => { await PushSubscription.deleteOne({ endpoint: String(req.body?.endpoint || ''), user: req.user._id }); res.json({ ok: true }); }));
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

// Weekly request counts per category; a forecast only for categories with 8+ weeks of history.
// Next 30 days = weekly rate x 30/7, shown as a range between a 4-week moving average and an 8-week linear trend.
const WEEK = 7 * 86400000;
export function forecastFromWeeks(weeks) {
  const last8 = weeks.slice(-8);
  const ma = last8.slice(-4).reduce((t, n) => t + n, 0) / 4;
  const n = last8.length; const xm = (n - 1) / 2; const ym = last8.reduce((t, v) => t + v, 0) / n;
  const slope = last8.reduce((t, v, i) => t + (i - xm) * (v - ym), 0) / last8.reduce((t, _v, i) => t + (i - xm) ** 2, 0);
  const trend = Math.max(0, ym + slope * (n - xm + 1.5)); // centre of the next ~4.3 weeks
  const k = 30 / 7;
  return { low: Math.max(0, Math.floor(Math.min(ma, trend) * k)), high: Math.ceil(Math.max(ma, trend) * k) };
}
async function demandForecast(categoryIds) {
  if (!categoryIds.length) return [];
  const now = Date.now();
  const [firsts, recent, cats] = await Promise.all([
    BuyerRequest.aggregate([{ $match: { category: { $in: categoryIds } } }, { $group: { _id: '$category', first: { $min: '$createdAt' } } }]),
    BuyerRequest.find({ category: { $in: categoryIds }, createdAt: { $gte: new Date(now - 12 * WEEK) } }).select('category createdAt').limit(10000).lean(),
    Category.find({ _id: { $in: categoryIds } }).select('name').lean(),
  ]);
  return cats.map((c) => {
    const first = firsts.find((f) => String(f._id) === String(c._id))?.first;
    const weeks = Array(12).fill(0);
    recent.filter((x) => String(x.category) === String(c._id)).forEach((x) => { const ago = Math.floor((now - new Date(x.createdAt).getTime()) / WEEK); if (ago < 12) weeks[11 - ago] += 1; });
    const enough = first && now - new Date(first).getTime() >= 8 * WEEK;
    return { category: c.name, weeks, next30: enough ? forecastFromWeeks(weeks) : null };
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
  // Trend: same categories, previous 30 days.
  const since60 = new Date(Date.now() - 60 * 86400000);
  const prev = await BuyerRequest.aggregate([{ $match: { createdAt: { $gte: since60, $lt: since30 }, category: { $in: demand.map((d) => d._id) } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]);
  // Top keywords in request titles: last 30 days vs the 30 before.
  const titles = await BuyerRequest.find({ createdAt: { $gte: since60 } }).select('title createdAt').limit(5000).lean();
  const kw = {};
  titles.forEach((t) => words(t.title).forEach((w) => { kw[w] ||= { keyword: w, requests: 0, previous: 0 }; kw[w][t.createdAt >= since30 ? 'requests' : 'previous'] += 1; }));
  const keywords = Object.values(kw).filter((k) => k.requests > 0).sort((a, b) => b.requests - a.requests).slice(0, 8);
  const unfilled = await BuyerRequest.countDocuments({ status: { $in: ['open', 'offers_received', 'supplier_sourcing'] }, category: { $in: myCats } });
  const forecast = await demandForecast(myCats);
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
    matching, unfilled, keywords, forecast,
  });
}));

// Optional AI advice from aggregated numbers only (no buyer text). Cached per seller for 24 h. Hidden when AI is unavailable.
dashboard.get('/insights/summary', allow('seller'), wrap(async (req, res) => {
  const key = `ai-insights:${req.user._id}`;
  const cached = await Setting.findOne({ key }).lean();
  if (cached?.value?.at && Date.now() - new Date(cached.value.at).getTime() < 86400000) return res.json({ summary: cached.value.text });
  const config = await aiConfig();
  if (!config) return res.json({ summary: null });
  const since30 = new Date(Date.now() - 30 * 86400000); const since60 = new Date(Date.now() - 60 * 86400000);
  const myCats = await Product.find({ seller: req.user._id, status: 'active' }).distinct('category');
  const [cats, cur, prev, unfilled, orders] = await Promise.all([
    Category.find({ _id: { $in: myCats } }).select('name').lean(),
    BuyerRequest.aggregate([{ $match: { createdAt: { $gte: since30 }, category: { $in: myCats } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
    BuyerRequest.aggregate([{ $match: { createdAt: { $gte: since60, $lt: since30 }, category: { $in: myCats } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
    BuyerRequest.countDocuments({ status: { $in: ['open', 'offers_received', 'supplier_sourcing'] }, category: { $in: myCats } }),
    Order.countDocuments({ seller: req.user._id, createdAt: { $gte: since30 }, status: { $ne: 'cancelled' } }),
  ]);
  const numbers = { categories: cats.map((c) => ({ name: c.name, requestsLast30Days: cur.find((x) => String(x._id) === String(c._id))?.n || 0, requestsPrevious30Days: prev.find((x) => String(x._id) === String(c._id))?.n || 0 })), unfilledRequestsInMyCategories: unfilled, myOrdersLast30Days: orders };
  const text = await withAITimeout((signal) => completeChat(config, 'You advise a seller on a marketplace. Using ONLY these aggregated numbers, write 2-3 short plain-English sentences of practical advice. Do not invent numbers, prices or guarantees.', [{ role: 'user', content: JSON.stringify(numbers) }], signal, { fast: true }), config.timeout);
  const summary = typeof text === 'string' && text.trim() ? text.trim().slice(0, 600) : null;
  if (summary) await Setting.updateOne({ key }, { value: { text: summary, at: new Date() } }, { upsert: true });
  res.json({ summary });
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
publicRoutes.get('/settings', wrap(async (_req, res) => { const s = await getSettings(); res.json({ platformName: s.platformName, supportEmail: s.supportEmail, supportPhone: s.supportPhone, officeAddress: s.officeAddress, socialLinks: s.socialLinks, deliveryFee: s.deliveryFee, paymentMode: s.paymentMode, cardLive: s.paymentMode === 'live' && await stripeReady() }); }));

// ---- Admin: platform-wide demand prediction ----
// Weekly request counts for the last 12 weeks per top-level category (subcategories roll up into their parent),
// a next-30-days forecast (same method as the seller insights; only with 8+ weeks of history), unmet demand
// (requests that expired or were cancelled without any offer) and open requests vs live listings per category.
function weekBuckets(dates, now) {
  const weeks = Array(12).fill(0);
  dates.forEach((d) => { const ago = Math.floor((now - new Date(d).getTime()) / WEEK); if (ago >= 0 && ago < 12) weeks[11 - ago] += 1; });
  return weeks;
}
export async function platformDemand() {
  const now = Date.now(); const since = new Date(now - 12 * WEEK);
  const [cats, recent, first, orders, unmet, open, listings] = await Promise.all([
    Category.find().select('name parent').lean(),
    BuyerRequest.find({ createdAt: { $gte: since } }).select('category createdAt').limit(50000).lean(),
    BuyerRequest.findOne().sort('createdAt').select('createdAt').lean(),
    Order.find({ createdAt: { $gte: since }, status: { $ne: 'cancelled' } }).select('createdAt').limit(50000).lean(),
    BuyerRequest.find({ status: { $in: ['expired', 'cancelled'] }, updatedAt: { $gte: new Date(now - 13 * WEEK) } }).select('category title matching.keywords').limit(5000).lean(),
    BuyerRequest.aggregate([{ $match: { status: { $in: ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'] } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
    Product.aggregate([{ $match: { status: 'active', approval: { $nin: ['pending', 'rejected'] }, stock: { $gt: 0 } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  // Unmet = no seller or supplier offer at all.
  const unmetIds = unmet.map((r) => r._id);
  const offered = new Set([...(await Offer.distinct('request', { request: { $in: unmetIds } })), ...(await SourcingOffer.distinct('request', { request: { $in: unmetIds } }))].map(String));
  const unmetReqs = unmet.filter((r) => !offered.has(String(r._id)));

  const top = new Map(cats.map((c) => [String(c._id), String(c.parent || c._id)]));
  const name = new Map(cats.map((c) => [String(c._id), c.name]));
  const roll = (id) => top.get(String(id)) || 'none';
  const enough = first && now - new Date(first.createdAt).getTime() >= 8 * WEEK;
  const group = (rows, key) => rows.reduce((m, r) => { const k = roll(r[key]); m[k] = (m[k] || 0) + (r.n ?? 1); return m; }, {});
  const openBy = group(open, '_id'); const listBy = group(listings, '_id'); const unmetBy = group(unmetReqs, 'category');
  const byCat = new Map();
  recent.forEach((r) => { const k = roll(r.category); if (!byCat.has(k)) byCat.set(k, []); byCat.get(k).push(r.createdAt); });
  const categories = [...new Set([...byCat.keys(), ...Object.keys(openBy)])].map((k) => {
    const weeks = weekBuckets(byCat.get(k) || [], now);
    const last4 = weeks.slice(-4).reduce((s, n) => s + n, 0); const prev4 = weeks.slice(-8, -4).reduce((s, n) => s + n, 0);
    return {
      category: k === 'none' ? 'No category' : name.get(k) || 'Removed category', weeks, last4,
      change: prev4 ? Math.round(((last4 - prev4) / prev4) * 100) : null,
      next30: enough ? forecastFromWeeks(weeks) : null,
      open: openBy[k] || 0, listings: listBy[k] || 0, unmet: unmetBy[k] || 0,
      gap: (openBy[k] || 0) > (listBy[k] || 0), // more open requests than in-stock listings: sellers are needed here
    };
  }).sort((a, b) => b.last4 - a.last4).slice(0, 15);
  const reqWeeks = weekBuckets(recent.map((r) => r.createdAt), now);
  const orderWeeks = weekBuckets(orders.map((o) => o.createdAt), now);
  const kw = {};
  unmetReqs.forEach((r) => (r.matching?.keywords?.length ? r.matching.keywords : words(r.title)).slice(0, 5).forEach((w) => { kw[w] = (kw[w] || 0) + 1; }));
  return {
    enoughHistory: !!enough,
    totals: { requests: { weeks: reqWeeks, next30: enough ? forecastFromWeeks(reqWeeks) : null }, orders: { weeks: orderWeeks, next30: enough ? forecastFromWeeks(orderWeeks) : null } },
    categories,
    unmetKeywords: Object.entries(kw).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([word, n]) => ({ word, n })),
    unmetTotal: unmetReqs.length,
    method: 'Weekly counts over 12 weeks. Next 30 days = a range between the 4-week moving average and the 8-week linear trend, shown once there are 8+ weeks of history.',
  };
}
