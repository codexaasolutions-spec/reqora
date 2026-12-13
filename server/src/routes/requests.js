import { Router } from 'express';
import mongoose from 'mongoose';
import { BuyerRequest, Offer, SourcingOffer, Order, Product, User, Category, Review } from '../models/index.js';
import { getSettings } from '../utils/settings.js';
import { orderNumber as newOrderNumber } from './orders.js';
import { protect, allow } from '../middleware/auth.js';
import { upload, pickImage } from '../middleware/upload.js';
import { ApiError, wrap, required, num, pick, paging, escapeRegex, notify, pushHistory } from '../utils/helpers.js';
import { requestKeywords, words } from '../utils/extract.js';
import { sellerReliability, offerRelevance } from '../utils/reliability.js';
import { categoryFilter } from '../utils/categories.js';
import { embed, nearest, TEXT } from '../utils/vector.js';
import { findAlternatives } from '../utils/recommend.js';

const r = Router();
r.use(protect);

const SELLER_VISIBLE = ['open', 'offers_received'];
const SUPPLIER_VISIBLE = ['supplier_sourcing', 'supplier_offers_received'];
const CLOSED = ['ordered', 'completed', 'cancelled', 'expired'];
const sid = (x) => String(x?._id || x);
const has = (arr, id) => (arr || []).some((x) => sid(x) === sid(id));

// Group size and saved/joined flags, without exposing who the other buyers are.
function shape(doc, user, full = false) {
  const parts = doc.participants || [];
  const out = { ...doc, participantCount: parts.length, totalQuantity: doc.quantity + parts.reduce((s, p) => s + (p.quantity || 0), 0) };
  if (user) {
    out.saved = has(doc.savedBy, user._id);
    const mine = parts.find((p) => sid(p.buyer) === sid(user._id));
    out.joined = mine ? { quantity: mine.quantity, order: mine.order } : null;
  }
  if (!full) { delete out.participants; delete out.savedBy; delete out.declinedBy; if (user?.role !== 'admin' && sid(doc.buyer) !== sid(user?._id)) delete out.buyer; }
  return out;
}

// Average review rating per seller, for offer cards and ranking.
export async function sellerRatings(ids) {
  const rows = await Review.aggregate([{ $match: { seller: { $in: ids } } }, { $group: { _id: '$seller', avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((x) => [String(x._id), { avg: Math.round(x.avg * 10) / 10, count: x.count }]));
}

// ---- Buyer: create / list ----
r.post('/', allow('buyer'), upload.single('image'), wrap(async (req, res) => {
  required(req.body, ['title', 'description', 'quantity']);
  const doc = {
    ...pick(req.body, ['title', 'description', 'deliveryCity', 'brand', 'specs']),
    quantity: num(req.body.quantity, 'Quantity', { min: 1, integer: true }),
    buyer: req.user._id, image: pickImage(req),
  };
  if (req.body.budget) doc.budget = num(req.body.budget, 'Maximum budget');
  if (req.body.minBudget) doc.minBudget = num(req.body.minBudget, 'Minimum budget');
  if (doc.minBudget && doc.budget && doc.minBudget > doc.budget) throw new ApiError(400, 'Minimum budget cannot be more than the maximum budget');
  if (req.body.condition) {
    if (!['any', 'new', 'used', 'refurbished'].includes(req.body.condition)) throw new ApiError(400, 'Invalid condition');
    doc.condition = req.body.condition;
  }
  if (req.body.category) {
    if (!(await Category.exists({ _id: req.body.category }))) throw new ApiError(400, 'Choose a valid category');
    doc.category = req.body.category;
  }
  doc.statusHistory = [{ status: 'open', by: req.user._id, note: 'Request submitted' }];
  const { requestValidityDays } = await getSettings();
  doc.expiresAt = new Date(Date.now() + (Number(requestValidityDays) || 14) * 86400000);
  const request = await BuyerRequest.create(doc);
  res.status(201).json({ request });
  // Matching runs after the response so posting never waits on AI or scoring.
  notifyMatchingSellers(request).catch(() => {});
}));

r.get('/mine', allow('buyer'), wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query);
  const filter = { buyer: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    BuyerRequest.find(filter).populate('category', 'name').sort('-createdAt').skip(skip).limit(limit).lean(),
    BuyerRequest.countDocuments(filter),
  ]);
  const ids = items.map((i) => i._id);
  const group = [{ $match: { request: { $in: ids }, status: 'pending' } }, { $group: { _id: '$request', n: { $sum: 1 } } }];
  const counts = [...await Offer.aggregate(group), ...await SourcingOffer.aggregate(group)];
  const map = {}; counts.forEach((c) => { map[String(c._id)] = (map[String(c._id)] || 0) + c.n; });
  res.json({ items: items.map((i) => ({ ...shape(i, req.user), pendingOffers: map[String(i._id)] || 0 })), total, page, pages: Math.ceil(total / limit) });
}));

// ---- Seller matching (deterministic, explained; no invented numbers) ----
// Points: same category 40, brand 20, keyword overlap with own listings 25, stock in the category 15.
// Notification ranking also adds seller rating (0-10; unrated sellers count as 3/5).
export const MATCH_FACTORS = 'Same category 40 · brand 20 · matching listings 25 · stock in category 15';
export function matchRequest(reqDoc, products) {
  const cat = String(reqDoc.category?._id || reqDoc.category || '');
  const inCat = products.filter((p) => String(p.category) === cat);
  const brand = String(reqDoc.brand || '').toLowerCase().trim();
  const keys = reqDoc.matching?.keywords?.length ? reqDoc.matching.keywords : words(`${reqDoc.title} ${reqDoc.specs || ''}`);
  let score = 0; const reasons = [];
  if (cat && inCat.length) { score += 40; reasons.push('Same category'); }
  if (brand && products.some((p) => String(p.brand || '').toLowerCase().trim() === brand)) { score += 20; reasons.push(`You sell ${reqDoc.brand}`); }
  const hits = {}; let matched = 0;
  for (const p of products) {
    const name = words(`${p.name} ${p.brand || ''}`);
    // A listing found by semantic search (AI service) counts as matching even without a shared word (e.g. 'joote' -> shoes).
    const hit = keys.find((k) => name.includes(k)) || (p._score >= 0.45 ? 'similar meaning' : null);
    if (hit) { matched += 1; hits[hit] = (hits[hit] || 0) + 1; }
  }
  if (matched) {
    const top = Object.entries(hits).sort((a, b) => b[1] - a[1])[0][0];
    score += Math.min(25, 10 + matched * 5);
    reasons.push(`${matched} of your products match '${top}'`);
  }
  if (inCat.some((p) => p.stock > 0)) { score += 15; reasons.push('In stock in this category'); }
  return { score, reasons };
}

async function notifyMatchingSellers(request) {
  const keywords = await requestKeywords(request);
  await BuyerRequest.updateOne({ _id: request._id }, { matching: { keywords, scoredAt: new Date() } });
  const brand = request.brand ? new RegExp(`^${escapeRegex(request.brand.trim())}$`, 'i') : null;
  const or = [];
  if (request.category) or.push({ category: request.category });
  if (brand) or.push({ brand });
  if (keywords.length) or.push({ $text: { $search: keywords.join(' ') } });
  // Semantic: store the request's vector and find listings with a similar meaning.
  let semantic = [];
  try {
    const [vec] = (await embed([TEXT.request(request)])) || [];
    if (vec?.length) {
      await BuyerRequest.updateOne({ _id: request._id }, { $set: { embedding: vec } });
      semantic = await nearest('product', vec, { filter: { status: 'active' }, limit: 60, minScore: 0.45 });
    }
  } catch (e) { console.error('semantic matching skipped', e.message); }
  if (!or.length && !semantic.length) return;
  // $text cannot sit inside $or with other clauses without its own index use, so query in parts.
  const parts = await Promise.all(or.map((c) => Product.find({ ...c, status: 'active' }).select('seller name brand category stock').limit(500).lean()));
  parts.push(semantic.map(({ seller, name, brand, category, stock, _id, _score }) => ({ _id, seller, name, brand, category, stock, _score })));
  const bySeller = {};
  for (const p of parts.flat()) (bySeller[String(p.seller)] ||= new Map()).set(String(p._id), p);
  const ids = Object.keys(bySeller);
  if (!ids.length) return;
  const suspended = new Set((await User.find({ _id: { $in: ids }, status: 'suspended' }).distinct('_id')).map(String));
  const ratings = await sellerRatings(ids.map((id) => new mongoose.Types.ObjectId(id)));
  const doc = { ...request.toObject(), matching: { keywords } };
  const ranked = ids.filter((id) => !suspended.has(id)).map((id) => {
    const m = matchRequest(doc, [...bySeller[id].values()]);
    const rating = ratings[id]?.count ? ratings[id].avg : 3;
    return { id, base: m.score, score: m.score + Math.round((rating / 5) * 10) };
  }).filter((x) => x.base >= 35).sort((a, b) => b.score - a.score).slice(0, 50);
  await Promise.all(ranked.map((x) => notify(x.id, 'new_request', `New buyer request: ${request.title}`, `/seller/requests/${request._id}`)));
}

// ---- Seller / supplier feed ----
// Buyers see the community feed (other buyers' open requests) to save or join them.
r.get('/feed', allow('seller', 'supplier', 'buyer'), wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query);
  const role = req.user.role;
  const filter = { status: { $in: role === 'supplier' ? SUPPLIER_VISIBLE : SELLER_VISIBLE } };
  if (role === 'supplier') filter.declinedBy = { $ne: req.user._id };
  if (role === 'buyer') {
    filter.buyer = { $ne: req.user._id };
    if (req.query.saved === 'true') { delete filter.status; filter.savedBy = req.user._id; }
    if (req.query.joined === 'true') { delete filter.status; filter['participants.buyer'] = req.user._id; }
  }
  if (req.query.category) filter.category = await categoryFilter(req.query.category);
  if (req.query.q) filter.$or = ['title', 'description'].map((f) => ({ [f]: new RegExp(escapeRegex(req.query.q), 'i') }));
  const bestSort = role === 'seller' && req.query.sort === 'best';
  const myProducts = role === 'seller' ? await Product.find({ seller: req.user._id, status: 'active' }).select('name brand category stock').limit(300).lean() : [];
  let [items, total] = await Promise.all([
    // Buyer identity and address are never exposed in the feed.
    // "Best match" ranks the 200 newest visible requests by match score, then pages through them.
    BuyerRequest.find(filter).select('-statusHistory').populate('category', 'name').sort('-createdAt').skip(bestSort ? 0 : skip).limit(bestSort ? 200 : limit).lean(),
    BuyerRequest.countDocuments(filter),
  ]);
  if (role === 'seller') items = items.map((i) => { const m = matchRequest(i, myProducts); return { ...i, matchScore: m.score, matchReasons: m.reasons, matchFactors: MATCH_FACTORS }; });
  if (bestSort) { total = Math.min(total, items.length); items = items.sort((a, b) => b.matchScore - a.matchScore).slice(skip, skip + limit); }
  const ids = items.map((i) => i._id);
  const counts = await Offer.aggregate([{ $match: { request: { $in: ids }, status: 'pending' } }, { $group: { _id: '$request', n: { $sum: 1 } } }]);
  const offerCount = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  if (role === 'buyer') return res.json({ items: items.map((i) => ({ ...shape(i, req.user), offerCount: offerCount[String(i._id)] || 0 })), total, page, pages: Math.ceil(total / limit) });
  const mine = role === 'seller'
    ? await Offer.find({ request: { $in: ids }, seller: req.user._id }).select('request status').lean()
    : await SourcingOffer.find({ request: { $in: ids }, supplier: req.user._id }).select('request status').lean();
  const mineMap = Object.fromEntries(mine.map((o) => [String(o.request), o.status]));
  res.json({ items: items.map((i) => ({ ...shape(i), offerCount: offerCount[String(i._id)] || 0, myOfferStatus: mineMap[String(i._id)] || null })), total, page, pages: Math.ceil(total / limit) });
}));

// Requests this seller escalated to suppliers.
r.get('/escalated/mine', allow('seller'), wrap(async (req, res) => {
  const items = await BuyerRequest.find({ 'escalation.seller': req.user._id }).select('-buyer').populate('category', 'name').sort('-updatedAt').lean();
  res.json({ items });
}));

// ---- Detail ----
// Buyer: products already listed that may fit this request (semantic when the AI service is on, else keywords).
r.get('/:id/alternatives', allow('buyer'), wrap(async (req, res) => {
  const doc = await BuyerRequest.findOne({ _id: req.params.id, buyer: req.user._id }).lean();
  if (!doc) throw new ApiError(404, 'Request not found');
  res.json(await findAlternatives({ text: `${doc.title} ${doc.brand || ''} ${doc.description || ''}`, category: doc.category, limit: 6 }));
}));

r.get('/:id', wrap(async (req, res) => {
  const reqDoc = await BuyerRequest.findById(req.params.id).populate('category', 'name').populate('buyer', 'name city').lean();
  if (!reqDoc) throw new ApiError(404, 'Request not found');
  const u = req.user;
  const isOwner = sid(reqDoc.buyer) === sid(u._id);
  let allowed = isOwner || u.role === 'admin';
  if (!allowed && u.role === 'seller') {
    allowed = SELLER_VISIBLE.includes(reqDoc.status) || sid(reqDoc.escalation?.seller) === sid(u._id)
      || !!(await Offer.exists({ request: reqDoc._id, seller: u._id }));
  }
  if (!allowed && u.role === 'supplier') {
    allowed = SUPPLIER_VISIBLE.includes(reqDoc.status) || !!(await SourcingOffer.exists({ request: reqDoc._id, supplier: u._id }));
  }
  if (!allowed && u.role === 'buyer') {
    allowed = SELLER_VISIBLE.includes(reqDoc.status) || has(reqDoc.savedBy, u._id) || (reqDoc.participants || []).some((p) => sid(p.buyer) === sid(u._id));
  }
  if (!allowed) throw new ApiError(403, 'You do not have access to this request');
  const firstName = reqDoc.buyer?.name?.split(' ')[0];
  const out = shape(reqDoc, u, u.role === 'admin');
  if (!isOwner && u.role !== 'admin') { out.buyer = { name: firstName }; delete out.statusHistory; }
  // The accepted offer's price lets group members order on the same terms.
  if (out.joined && reqDoc.status === 'ordered' && reqDoc.acceptedOffer) {
    out.groupOffer = await Offer.findById(reqDoc.acceptedOffer).select('price deliveryDays description seller').populate('seller', 'businessName name').lean();
  }
  res.json({ request: out, isOwner });
}));

r.patch('/:id', allow('buyer'), upload.single('image'), wrap(async (req, res) => {
  const doc = await ownRequest(req);
  if (!SELLER_VISIBLE.includes(doc.status) || (await Offer.exists({ request: doc._id }))) throw new ApiError(409, 'Only requests without offers can be edited');
  Object.assign(doc, pick(req.body, ['title', 'description', 'deliveryCity', 'brand', 'specs']));
  if (req.body.quantity) doc.quantity = num(req.body.quantity, 'Quantity', { min: 1, integer: true });
  if (req.body.budget !== undefined) doc.budget = req.body.budget === '' ? undefined : num(req.body.budget, 'Maximum budget');
  if (req.body.minBudget !== undefined) doc.minBudget = req.body.minBudget === '' ? undefined : num(req.body.minBudget, 'Minimum budget');
  if (doc.minBudget && doc.budget && doc.minBudget > doc.budget) throw new ApiError(400, 'Minimum budget cannot be more than the maximum budget');
  if (req.body.condition && ['any', 'new', 'used', 'refurbished'].includes(req.body.condition)) doc.condition = req.body.condition;
  const image = pickImage(req);
  if (image) doc.image = image;
  await doc.save();
  res.json({ request: doc });
}));

async function ownRequest(req) {
  const doc = await BuyerRequest.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Request not found');
  if (sid(doc.buyer) !== sid(req.user._id)) throw new ApiError(403, 'This request belongs to another buyer');
  return doc;
}

r.post('/:id/cancel', allow('buyer'), wrap(async (req, res) => {
  const doc = await ownRequest(req);
  if (CLOSED.includes(doc.status)) throw new ApiError(409, 'This request can no longer be cancelled');
  doc.status = 'cancelled';
  pushHistory(doc, 'cancelled', req.user._id, req.body.reason || 'Cancelled by buyer');
  await doc.save();
  const offers = await Offer.find({ request: doc._id, status: 'pending' });
  await Offer.updateMany({ request: doc._id, status: 'pending' }, { status: 'rejected' });
  await SourcingOffer.updateMany({ request: doc._id, status: 'pending' }, { status: 'rejected' });
  await Promise.all(offers.map((o) => notify(o.seller, 'request_cancelled', `Request cancelled: ${doc.title}`, '/seller/offers')));
  res.json({ request: doc });
}));

// Buyer: alert me when a matching product is listed (own open request).
r.post('/:id/alert', allow('buyer'), wrap(async (req, res) => {
  const doc = await BuyerRequest.findOne({ _id: req.params.id, buyer: req.user._id });
  if (!doc) throw new ApiError(404, 'Request not found');
  const on = req.body.on !== false;
  if (on && !['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'].includes(doc.status)) throw new ApiError(409, 'Alerts can only be turned on for open requests');
  doc.alert = on; await doc.save();
  res.json({ alert: doc.alert });
}));

// ---- Offers on a request ----
r.get('/:id/offers', wrap(async (req, res) => {
  const doc = await BuyerRequest.findById(req.params.id).lean();
  if (!doc) throw new ApiError(404, 'Request not found');
  const isOwner = sid(doc.buyer) === sid(req.user._id);
  const filter = { request: doc._id };
  if (req.user.role === 'seller') filter.seller = req.user._id;      // sellers only see their own offer
  else if (!isOwner && req.user.role !== 'admin') throw new ApiError(403, 'You do not have access to these offers');
  const offers = await Offer.find(filter).populate('seller', 'businessName name city')
    .populate('product', 'name image stock condition brand').sort('price').lean();
  const sellerIds = offers.map((o) => o.seller?._id).filter(Boolean);
  const [ratings, reliability] = await Promise.all([sellerRatings(sellerIds), sellerReliability(sellerIds)]);
  res.json({ items: offers.map((o) => ({ ...o, sellerRating: ratings[sid(o.seller)] || { avg: 0, count: 0 }, sellerReliability: reliability[sid(o.seller)] || null, ...offerRelevance(doc, o) })) });
}));

r.post('/:id/offers', allow('seller'), wrap(async (req, res) => {
  required(req.body, ['price', 'quantity', 'deliveryDays']);
  const doc = await BuyerRequest.findById(req.params.id);
  if (!doc || !SELLER_VISIBLE.includes(doc.status)) throw new ApiError(409, 'This request is not accepting offers');
  if (await Offer.exists({ request: doc._id, seller: req.user._id, status: 'pending' })) throw new ApiError(409, 'You already have a pending offer on this request. Edit or withdraw it first.');
  const data = {
    request: doc._id, seller: req.user._id,
    price: num(req.body.price, 'Price'), quantity: num(req.body.quantity, 'Quantity', { min: 1, integer: true }),
    deliveryDays: num(req.body.deliveryDays, 'Delivery days', { integer: true }), description: req.body.description,
  };
  if (req.body.product) {
    const p = await Product.findOne({ _id: req.body.product, seller: req.user._id, status: 'active' });
    if (!p) throw new ApiError(400, 'Choose one of your active products');
    if (p.stock < data.quantity) throw new ApiError(400, `Only ${p.stock} in stock for ${p.name}`);
    data.product = p._id;
  }
  if (req.body.sourcingOffer) {
    const so = await SourcingOffer.findOne({ _id: req.body.sourcingOffer, seller: req.user._id, request: doc._id, status: 'accepted' });
    if (!so) throw new ApiError(400, 'That sourcing offer is not available');
    data.sourcingOffer = so._id;
  }
  const offer = await Offer.create(data);
  if (doc.status === 'open') { doc.status = 'offers_received'; pushHistory(doc, 'offers_received', req.user._id, 'First offer received'); await doc.save(); }
  await notify(doc.buyer, 'new_offer', `New offer on "${doc.title}"`, `/buyer/requests/${doc._id}`);
  res.status(201).json({ offer });
}));

// ---- Escalation to suppliers ----
r.post('/:id/escalate', allow('seller'), wrap(async (req, res) => {
  required(req.body, ['note']);
  const doc = await BuyerRequest.findOneAndUpdate(
    { _id: req.params.id, status: { $in: SELLER_VISIBLE } },
    { status: 'supplier_sourcing', escalation: { seller: req.user._id, note: req.body.note, at: new Date() } }, { new: true });
  if (!doc) throw new ApiError(409, 'This request cannot be escalated right now');
  pushHistory(doc, 'supplier_sourcing', req.user._id, `Escalated to suppliers: ${req.body.note}`);
  await doc.save();
  const suppliers = await User.find({ role: 'supplier', status: { $ne: 'suspended' } }).select('_id');
  await Promise.all(suppliers.map((s) => notify(s._id, 'sourcing_request', `New sourcing request: ${doc.title}`, `/supplier/requests/${doc._id}`)));
  await notify(doc.buyer, 'escalated', `Your request "${doc.title}" is being sourced from suppliers`, `/buyer/requests/${doc._id}`);
  res.json({ request: doc });
}));

// ---- Sourcing offers on a request ----
r.get('/:id/sourcing-offers', wrap(async (req, res) => {
  const doc = await BuyerRequest.findById(req.params.id).lean();
  if (!doc) throw new ApiError(404, 'Request not found');
  const filter = { request: doc._id };
  if (req.user.role === 'supplier') filter.supplier = req.user._id;
  else if (req.user.role === 'seller') { if (sid(doc.escalation?.seller) !== sid(req.user._id)) throw new ApiError(403, 'Only the escalating seller can view sourcing offers'); }
  else if (req.user.role === 'buyer') { if (sid(doc.buyer) !== sid(req.user._id) || doc.escalation?.seller) throw new ApiError(403, 'Not allowed'); }
  else if (req.user.role !== 'admin') throw new ApiError(403, 'Not allowed');
  const items = await SourcingOffer.find(filter).populate('supplier', 'businessName name city').sort('price').lean();
  res.json({ items });
}));

r.post('/:id/sourcing-offers', allow('supplier'), wrap(async (req, res) => {
  required(req.body, ['price', 'quantity', 'deliveryDays']);
  const doc = await BuyerRequest.findById(req.params.id);
  if (!doc || !SUPPLIER_VISIBLE.includes(doc.status)) throw new ApiError(409, 'This request is not open for sourcing offers');
  if (await SourcingOffer.exists({ request: doc._id, supplier: req.user._id, status: 'pending' })) throw new ApiError(409, 'You already have a pending offer on this request');
  const offer = await SourcingOffer.create({
    request: doc._id, supplier: req.user._id, seller: doc.escalation?.seller,
    price: num(req.body.price, 'Price'), quantity: num(req.body.quantity, 'Quantity', { min: 1, integer: true }),
    deliveryDays: num(req.body.deliveryDays, 'Delivery days', { integer: true }), description: req.body.description,
  });
  if (doc.status === 'supplier_sourcing') { doc.status = 'supplier_offers_received'; pushHistory(doc, 'supplier_offers_received', req.user._id, 'Supplier offer received'); await doc.save(); }
  if (doc.escalation?.seller) await notify(doc.escalation.seller, 'sourcing_offer', `New supplier offer on "${doc.title}"`, `/seller/escalations/${doc._id}`);
  else await notify(doc.buyer, 'new_offer', `New supplier offer on "${doc.title}"`, `/buyer/requests/${doc._id}`);
  res.status(201).json({ offer });
}));

// ---- Supplier: decline an opportunity (hides it from their feed) ----
r.post('/:id/decline', allow('supplier'), wrap(async (req, res) => {
  const doc = await BuyerRequest.findByIdAndUpdate(req.params.id, { $addToSet: { declinedBy: req.user._id } }, { new: true });
  if (!doc) throw new ApiError(404, 'Request not found');
  res.json({ ok: true });
}));

// ---- Buyer: save for alerts ----
r.post('/:id/save', allow('buyer'), wrap(async (req, res) => {
  const doc = await BuyerRequest.findById(req.params.id).select('savedBy buyer');
  if (!doc) throw new ApiError(404, 'Request not found');
  const saved = has(doc.savedBy, req.user._id);
  await BuyerRequest.updateOne({ _id: doc._id }, saved ? { $pull: { savedBy: req.user._id } } : { $addToSet: { savedBy: req.user._id } });
  res.json({ saved: !saved });
}));

// ---- Group buying: join / leave a shared request, then order on the accepted offer's terms ----
r.post('/:id/join', allow('buyer'), wrap(async (req, res) => {
  const quantity = num(req.body.quantity, 'Quantity', { min: 1, integer: true });
  const doc = await BuyerRequest.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Request not found');
  if (sid(doc.buyer) === sid(req.user._id)) throw new ApiError(409, 'This is your own request');
  if (!SELLER_VISIBLE.includes(doc.status)) throw new ApiError(409, 'This request is no longer open to join');
  if (doc.participants.some((p) => sid(p.buyer) === sid(req.user._id))) throw new ApiError(409, 'You have already joined this request');
  doc.participants.push({ buyer: req.user._id, quantity });
  await doc.save();
  await notify(doc.buyer, 'request', `A buyer joined your request "${doc.title}" (+${quantity})`, `/buyer/requests/${doc._id}`);
  res.json({ request: shape(doc.toObject(), req.user) });
}));

r.post('/:id/leave', allow('buyer'), wrap(async (req, res) => {
  const doc = await BuyerRequest.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Request not found');
  const p = doc.participants.find((x) => sid(x.buyer) === sid(req.user._id));
  if (!p) throw new ApiError(409, 'You have not joined this request');
  if (p.order) throw new ApiError(409, 'You already placed an order for this request');
  doc.participants = doc.participants.filter((x) => sid(x.buyer) !== sid(req.user._id));
  await doc.save();
  res.json({ ok: true });
}));

r.post('/:id/group-order', allow('buyer'), wrap(async (req, res) => {
  required(req.body, ['shippingAddress']);
  const doc = await BuyerRequest.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Request not found');
  const p = doc.participants.find((x) => sid(x.buyer) === sid(req.user._id));
  if (!p) throw new ApiError(403, 'Join this request first');
  if (p.order) throw new ApiError(409, 'You already placed an order for this request');
  if (doc.status !== 'ordered' || !doc.acceptedOffer) throw new ApiError(409, 'No offer has been accepted for this request yet');
  const offer = await Offer.findById(doc.acceptedOffer);
  if (!offer) throw new ApiError(409, 'The accepted offer is no longer available');
  let reserved = false;
  if (offer.product) {
    const prod = await Product.findOneAndUpdate({ _id: offer.product, status: 'active', stock: { $gte: p.quantity } }, { $inc: { stock: -p.quantity } });
    if (!prod) throw new ApiError(409, 'The seller does not have enough stock for your quantity');
    reserved = true;
  }
  try {
    const order = await Order.create({
      orderNumber: newOrderNumber(), kind: 'offer', buyer: req.user._id, seller: offer.seller, request: doc._id, offer: offer._id,
      item: { title: doc.title, description: offer.description, quantity: p.quantity, unitPrice: offer.price },
      subtotal: offer.price * p.quantity, total: offer.price * p.quantity, shippingAddress: req.body.shippingAddress,
      statusHistory: [{ status: 'pending', by: req.user._id, note: 'Group order on the accepted offer' }],
    });
    p.order = order._id; await doc.save();
    await notify(offer.seller, 'new_order', `Group order ${order.orderNumber} on "${doc.title}"`, `/seller/orders/${order._id}`);
    res.status(201).json({ order });
  } catch (e) {
    if (reserved) await Product.updateOne({ _id: offer.product }, { $inc: { stock: p.quantity } });
    throw e;
  }
}));

// ---- Background jobs: automatic escalation and expiry (run from server.js every few minutes) ----
export async function runRequestJobs() {
  const { escalationHours, requestValidityDays } = await getSettings();
  const now = Date.now();
  const cutoff = new Date(now - (Number(escalationHours) || 48) * 3600000);
  const stale = await BuyerRequest.find({ status: 'open', createdAt: { $lte: cutoff }, 'escalation.at': { $exists: false } }).limit(50);
  if (stale.length) {
    const suppliers = await User.find({ role: 'supplier', status: { $ne: 'suspended' } }).select('_id');
    for (const doc of stale) {
      const claimed = await BuyerRequest.findOneAndUpdate({ _id: doc._id, status: 'open' },
        { status: 'supplier_sourcing', escalation: { auto: true, at: new Date(), note: `No seller offer within ${escalationHours} hours` } }, { new: true });
      if (!claimed) continue;
      pushHistory(claimed, 'supplier_sourcing', undefined, `Escalated to suppliers automatically: no seller offer within ${escalationHours} hours`);
      await claimed.save();
      await Promise.all(suppliers.map((s) => notify(s._id, 'sourcing_request', `New sourcing request: ${claimed.title}`, `/supplier/requests/${claimed._id}`)));
      await notify(claimed.buyer, 'escalated', `No seller answered "${claimed.title}" in time, so suppliers have been asked to source it`, `/buyer/requests/${claimed._id}`);
    }
  }
  // Requests posted before expiry dates existed get a full validity period from now, so none expire the moment this ships.
  await BuyerRequest.updateMany({ expiresAt: { $exists: false }, status: { $nin: CLOSED } }, { expiresAt: new Date(now + (Number(requestValidityDays) || 14) * 86400000) });
  const expired = await BuyerRequest.find({ status: { $in: [...SELLER_VISIBLE, ...SUPPLIER_VISIBLE] }, expiresAt: { $lte: new Date(now) } }).limit(50);
  for (const doc of expired) {
    const claimed = await BuyerRequest.findOneAndUpdate({ _id: doc._id, status: doc.status }, { status: 'expired' }, { new: true });
    if (!claimed) continue;
    pushHistory(claimed, 'expired', undefined, 'Request validity period ended'); await claimed.save();
    await Offer.updateMany({ request: doc._id, status: 'pending' }, { status: 'rejected' });
    await SourcingOffer.updateMany({ request: doc._id, status: 'pending' }, { status: 'rejected' });
    await notify(doc.buyer, 'request', `Your request "${doc.title}" expired`, `/buyer/requests/${doc._id}`);
  }
}

export default r;
export { SELLER_VISIBLE, SUPPLIER_VISIBLE, CLOSED };
