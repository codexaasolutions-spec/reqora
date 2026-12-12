import { Router } from 'express';
import { BuyerRequest, Offer, SourcingOffer, Order, Product, User, Category } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { upload, pickImage } from '../middleware/upload.js';
import { ApiError, wrap, required, num, pick, paging, escapeRegex, notify, pushHistory } from '../utils/helpers.js';

const r = Router();
r.use(protect);

const SELLER_VISIBLE = ['open', 'offers_received'];
const SUPPLIER_VISIBLE = ['supplier_sourcing', 'supplier_offers_received'];
const CLOSED = ['ordered', 'completed', 'cancelled'];
const sid = (x) => String(x?._id || x);

// ---- Buyer: create / list ----
r.post('/', allow('buyer'), upload.single('image'), wrap(async (req, res) => {
  required(req.body, ['title', 'description', 'quantity']);
  const doc = {
    ...pick(req.body, ['title', 'description', 'deliveryCity']),
    quantity: num(req.body.quantity, 'Quantity', { min: 1, integer: true }),
    buyer: req.user._id, image: pickImage(req),
  };
  if (req.body.budget) doc.budget = num(req.body.budget, 'Budget');
  if (req.body.category) {
    if (!(await Category.exists({ _id: req.body.category }))) throw new ApiError(400, 'Choose a valid category');
    doc.category = req.body.category;
  }
  doc.statusHistory = [{ status: 'open', by: req.user._id, note: 'Request submitted' }];
  const request = await BuyerRequest.create(doc);
  // Notify sellers who have an active product in the same category (simple rule-based matching).
  if (doc.category) {
    const sellers = await Product.find({ category: doc.category, status: 'active' }).distinct('seller');
    await Promise.all(sellers.map((s) => notify(s, 'new_request', `New buyer request: ${request.title}`, `/seller/requests/${request._id}`)));
  }
  res.status(201).json({ request });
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
  const counts = await Offer.aggregate([{ $match: { request: { $in: ids }, status: 'pending' } }, { $group: { _id: '$request', n: { $sum: 1 } } }]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({ items: items.map((i) => ({ ...i, pendingOffers: map[String(i._id)] || 0 })), total, page, pages: Math.ceil(total / limit) });
}));

// ---- Seller / supplier feed ----
r.get('/feed', allow('seller', 'supplier'), wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query);
  const filter = { status: { $in: req.user.role === 'seller' ? SELLER_VISIBLE : SUPPLIER_VISIBLE } };
  if (req.query.category) filter.category = req.query.category;
  if (req.query.q) filter.$or = ['title', 'description'].map((f) => ({ [f]: new RegExp(escapeRegex(req.query.q), 'i') }));
  const [items, total] = await Promise.all([
    // Buyer identity and address are never exposed in the feed.
    BuyerRequest.find(filter).select('-buyer -statusHistory').populate('category', 'name').sort('-createdAt').skip(skip).limit(limit).lean(),
    BuyerRequest.countDocuments(filter),
  ]);
  const ids = items.map((i) => i._id);
  const mine = req.user.role === 'seller'
    ? await Offer.find({ request: { $in: ids }, seller: req.user._id }).select('request status').lean()
    : await SourcingOffer.find({ request: { $in: ids }, supplier: req.user._id }).select('request status').lean();
  const mineMap = Object.fromEntries(mine.map((o) => [String(o.request), o.status]));
  res.json({ items: items.map((i) => ({ ...i, myOfferStatus: mineMap[String(i._id)] || null })), total, page, pages: Math.ceil(total / limit) });
}));

// Requests this seller escalated to suppliers.
r.get('/escalated/mine', allow('seller'), wrap(async (req, res) => {
  const items = await BuyerRequest.find({ 'escalation.seller': req.user._id }).select('-buyer').populate('category', 'name').sort('-updatedAt').lean();
  res.json({ items });
}));

// ---- Detail ----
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
  if (!allowed) throw new ApiError(403, 'You do not have access to this request');
  if (!isOwner && u.role !== 'admin') { reqDoc.buyer = { name: reqDoc.buyer?.name?.split(' ')[0] }; }
  res.json({ request: reqDoc, isOwner });
}));

r.patch('/:id', allow('buyer'), upload.single('image'), wrap(async (req, res) => {
  const doc = await ownRequest(req);
  if (!SELLER_VISIBLE.includes(doc.status) || (await Offer.exists({ request: doc._id }))) throw new ApiError(409, 'Only requests without offers can be edited');
  Object.assign(doc, pick(req.body, ['title', 'description', 'deliveryCity']));
  if (req.body.quantity) doc.quantity = num(req.body.quantity, 'Quantity', { min: 1, integer: true });
  if (req.body.budget !== undefined) doc.budget = req.body.budget === '' ? undefined : num(req.body.budget, 'Budget');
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

// ---- Offers on a request ----
r.get('/:id/offers', wrap(async (req, res) => {
  const doc = await BuyerRequest.findById(req.params.id).lean();
  if (!doc) throw new ApiError(404, 'Request not found');
  const isOwner = sid(doc.buyer) === sid(req.user._id);
  const filter = { request: doc._id };
  if (req.user.role === 'seller') filter.seller = req.user._id;      // sellers only see their own offer
  else if (!isOwner && req.user.role !== 'admin') throw new ApiError(403, 'You do not have access to these offers');
  const offers = await Offer.find(filter).populate('seller', 'businessName name city')
    .populate('product', 'name image stock').sort('price').lean();
  res.json({ items: offers });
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
    request: doc._id, supplier: req.user._id, seller: doc.escalation.seller,
    price: num(req.body.price, 'Price'), quantity: num(req.body.quantity, 'Quantity', { min: 1, integer: true }),
    deliveryDays: num(req.body.deliveryDays, 'Delivery days', { integer: true }), description: req.body.description,
  });
  if (doc.status === 'supplier_sourcing') { doc.status = 'supplier_offers_received'; pushHistory(doc, 'supplier_offers_received', req.user._id, 'Supplier offer received'); await doc.save(); }
  await notify(doc.escalation.seller, 'sourcing_offer', `New supplier offer on "${doc.title}"`, `/seller/escalations/${doc._id}`);
  res.status(201).json({ offer });
}));

export default r;
export { SELLER_VISIBLE, SUPPLIER_VISIBLE, CLOSED };
