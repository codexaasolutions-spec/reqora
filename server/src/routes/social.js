import { Router } from 'express';
import { Conversation, Message, Product, Offer, SourcingOffer, BuyerRequest, Order, Review, Dispute, Report, Payout, User, Notification } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { upload, pickImage } from '../middleware/upload.js';
import { ApiError, wrap, required, num, notify } from '../utils/helpers.js';
import { emitTo, presenceOf } from '../utils/realtime.js';

const sid = (x) => String(x?._id || x);
const same = (a, b) => sid(a) === sid(b);

// ================= Chat =================
// A conversation always hangs off something real (a product, an offer, a supplier offer or an order),
// and only the two people linked through it can talk.
export const chats = Router();
chats.use(protect);

async function resolveContext(user, kind, id) {
  if (kind === 'product') {
    const p = await Product.findById(id).select('name seller');
    if (!p) throw new ApiError(404, 'Product not found');
    if (user.role !== 'buyer') throw new ApiError(403, 'Only buyers can message a seller about a product');
    return { other: p.seller, ctx: { kind, ref: p._id, title: p.name } };
  }
  if (kind === 'order') {
    const o = await Order.findById(id).select('buyer seller orderNumber item');
    if (!o) throw new ApiError(404, 'Order not found');
    if (same(o.buyer, user._id)) return { other: o.seller, ctx: { kind, ref: o._id, title: `Order ${o.orderNumber}` } };
    if (same(o.seller, user._id)) return { other: o.buyer, ctx: { kind, ref: o._id, title: `Order ${o.orderNumber}` } };
    throw new ApiError(403, 'You are not part of this order');
  }
  if (kind === 'offer') {
    const o = await Offer.findById(id).select('seller request');
    const rq = o && await BuyerRequest.findById(o.request).select('buyer title');
    if (!o || !rq) throw new ApiError(404, 'Offer not found');
    const ctx = { kind, ref: o._id, title: rq.title, link: String(rq._id) };
    if (same(rq.buyer, user._id)) return { other: o.seller, ctx };
    if (same(o.seller, user._id)) return { other: rq.buyer, ctx };
    throw new ApiError(403, 'You are not part of this offer');
  }
  if (kind === 'sourcing') {
    const o = await SourcingOffer.findById(id).select('supplier seller request');
    const rq = o && await BuyerRequest.findById(o.request).select('buyer title escalation');
    if (!o || !rq) throw new ApiError(404, 'Supplier offer not found');
    const ctx = { kind, ref: o._id, title: rq.title, link: String(rq._id) };
    // Auto-escalated requests: buyer and supplier talk. Seller-escalated requests: the seller and supplier talk.
    const counterpart = rq.escalation?.seller || rq.buyer;
    if (same(counterpart, user._id)) return { other: o.supplier, ctx };
    if (same(o.supplier, user._id)) return { other: counterpart, ctx };
    throw new ApiError(403, 'You are not part of this offer');
  }
  throw new ApiError(400, 'Unknown conversation type');
}

const convView = async (c, me) => {
  const other = c.participants.find((p) => !same(p, me));
  const unread = await Message.countDocuments({ conversation: c._id, sender: { $ne: me }, read: false });
  return { _id: c._id, context: c.context, lastText: c.lastText, lastAt: c.lastAt, other: other && { ...(other.toObject?.() || other), ...presenceOf(other) }, unread };
};

chats.get('/', wrap(async (req, res) => {
  const list = await Conversation.find({ participants: req.user._id }).populate('participants', 'name businessName role').sort('-lastAt').limit(100).lean();
  res.json({ items: await Promise.all(list.map((c) => convView(c, req.user._id))) });
}));

chats.get('/unread', wrap(async (req, res) => {
  const ids = await Conversation.find({ participants: req.user._id }).distinct('_id');
  res.json({ unread: await Message.countDocuments({ conversation: { $in: ids }, sender: { $ne: req.user._id }, read: false }) });
}));

chats.post('/', wrap(async (req, res) => {
  required(req.body, ['kind', 'id']);
  const { other, ctx } = await resolveContext(req.user, req.body.kind, req.body.id);
  if (same(other, req.user._id)) throw new ApiError(400, 'You cannot message yourself');
  let c = await Conversation.findOne({ participants: { $all: [req.user._id, other] }, 'context.kind': ctx.kind, 'context.ref': ctx.ref });
  if (!c) c = await Conversation.create({ participants: [req.user._id, other], context: ctx, lastAt: new Date() });
  res.status(201).json({ conversation: { _id: c._id } });
}));

async function ownConversation(req) {
  const c = await Conversation.findById(req.params.id).populate('participants', 'name businessName role');
  if (!c || !c.participants.some((p) => same(p, req.user._id))) throw new ApiError(404, 'Conversation not found');
  return c;
}

chats.get('/:id', wrap(async (req, res) => {
  const c = await ownConversation(req);
  const filter = { conversation: c._id };
  if (req.query.after) filter.createdAt = { $gt: new Date(req.query.after) };
  const messages = await Message.find(filter).sort('createdAt').limit(300).lean();
  const seen = await Message.updateMany({ conversation: c._id, sender: { $ne: req.user._id }, read: false }, { read: true });
  // Tell the other person their messages were seen, so "Sent" turns into "Seen" without a refresh.
  if (seen.modifiedCount) { const other = c.participants.find((p) => !same(p, req.user._id)); emitTo(other, 'read', { conversation: String(c._id) }); }
  res.json({ conversation: await convView(c.toObject(), req.user._id), messages });
}));

chats.post('/:id/messages', upload.single('image'), wrap(async (req, res) => {
  const c = await ownConversation(req);
  const text = (req.body.text || '').trim();
  const image = pickImage(req);
  if (!text && !image) throw new ApiError(400, 'Write a message or attach an image');
  const m = await Message.create({ conversation: c._id, sender: req.user._id, text, image });
  c.lastText = text || 'Photo'; c.lastAt = new Date(); await c.save();
  const other = c.participants.find((p) => !same(p, req.user._id));
  // Push the message instantly to both people (the sender may have other tabs open).
  const payload = { conversation: String(c._id), message: m.toObject() };
  emitTo(other._id, 'message', payload); emitTo(req.user._id, 'message', payload);
  const link = `/${other.role}/messages/${c._id}`;
  // One unread notification per conversation is enough.
  if (!(await Notification.exists({ user: other._id, link, read: false }))) {
    await notify(other._id, 'message', `New message from ${req.user.businessName || req.user.name} about ${c.context?.title || 'your conversation'}`, link);
  }
  res.status(201).json({ message: m });
}));

// ================= Reviews =================
export const reviews = Router();
reviews.use(protect);

async function refreshRating(productId) {
  if (!productId) return;
  const [a] = await Review.aggregate([{ $match: { product: productId } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Product.updateOne({ _id: productId }, { rating: { avg: a ? Math.round(a.avg * 10) / 10 : 0, count: a?.count || 0 } });
}

// Only the buyer of a delivered or completed order can review, once per product (or once per order).
reviews.post('/', allow('buyer'), wrap(async (req, res) => {
  required(req.body, ['order', 'rating']);
  const rating = num(req.body.rating, 'Rating', { min: 1, integer: true });
  if (rating > 5) throw new ApiError(400, 'Rating must be between 1 and 5');
  const order = await Order.findById(req.body.order);
  if (!order || !same(order.buyer, req.user._id)) throw new ApiError(404, 'Order not found');
  if (!['delivered', 'completed'].includes(order.status)) throw new ApiError(409, 'You can review an order after it is delivered');
  let product;
  if (order.kind === 'product') {
    const item = order.items.find((i) => same(i.product, req.body.product));
    if (!item) throw new ApiError(400, 'Choose a product from this order');
    if (item.reviewed) throw new ApiError(409, 'You already reviewed this product');
    product = item.product;
    order.items.forEach((i) => { if (same(i.product, product)) i.reviewed = true; }); // one review covers every variant line of the product
    order.reviewed = order.items.every((i) => i.reviewed);
  } else {
    if (order.reviewed) throw new ApiError(409, 'You already reviewed this order');
    if (order.offer) product = (await Offer.findById(order.offer).select('product'))?.product;
    order.reviewed = true;
  }
  const review = await Review.create({ product, seller: order.seller, buyer: req.user._id, order: order._id, rating, comment: req.body.comment });
  await order.save();
  await refreshRating(product);
  await notify(order.seller, 'review', `New ${rating}-star review on order ${order.orderNumber}`, '/seller/reviews');
  res.status(201).json({ review });
}));

reviews.get('/mine', allow('seller', 'supplier'), wrap(async (req, res) => {
  const items = await Review.find({ seller: req.user._id }).populate('product', 'name').populate('buyer', 'name').sort('-createdAt').limit(100).lean();
  res.json({ items: items.map((x) => ({ ...x, buyer: { name: x.buyer?.name?.split(' ')[0] } })) });
}));

reviews.post('/:id/reply', allow('seller', 'supplier'), wrap(async (req, res) => {
  required(req.body, ['reply']);
  const r = await Review.findOneAndUpdate({ _id: req.params.id, seller: req.user._id }, { sellerReply: req.body.reply }, { new: true });
  if (!r) throw new ApiError(404, 'Review not found');
  res.json({ review: r });
}));

// ================= Disputes =================
export const disputes = Router();
disputes.use(protect);

disputes.post('/', allow('buyer'), wrap(async (req, res) => {
  required(req.body, ['order', 'reason']);
  const order = await Order.findById(req.body.order).populate('seller', 'role');
  if (!order || !same(order.buyer, req.user._id)) throw new ApiError(404, 'Order not found');
  if (!['shipped', 'delivered', 'completed'].includes(order.status)) throw new ApiError(409, 'You can open a dispute once the order has shipped. Before that, cancel it or message the seller.');
  if (await Dispute.exists({ order: order._id })) throw new ApiError(409, 'A dispute is already open for this order');
  const d = await Dispute.create({ order: order._id, buyer: req.user._id, seller: order.seller._id, reason: req.body.reason,
    entries: [{ by: req.user._id, role: 'buyer', text: req.body.details || req.body.reason }] });
  await notify(order.seller._id, 'dispute', `A dispute was opened on order ${order.orderNumber}`, `/${order.seller.role}/orders/${order._id}`);
  const admins = await User.find({ role: 'admin' }).select('_id');
  await Promise.all(admins.map((a) => notify(a._id, 'dispute', `New dispute on order ${order.orderNumber}`, '/admin/disputes')));
  res.status(201).json({ dispute: d });
}));

disputes.post('/:id/entries', upload.single('image'), wrap(async (req, res) => {
  const d = await Dispute.findById(req.params.id).populate('order', 'orderNumber');
  if (!d) throw new ApiError(404, 'Dispute not found');
  const role = req.user.role === 'admin' ? 'admin' : same(d.buyer, req.user._id) ? 'buyer' : same(d.seller, req.user._id) ? 'seller' : null;
  if (!role) throw new ApiError(403, 'You are not part of this dispute');
  if (['resolved_buyer', 'resolved_seller', 'closed'].includes(d.status)) throw new ApiError(409, 'This dispute is closed');
  const text = (req.body.text || '').trim(); const image = pickImage(req);
  if (!text && !image) throw new ApiError(400, 'Write a statement or attach evidence');
  d.entries.push({ by: req.user._id, role, text, image });
  await d.save();
  const to = role === 'buyer' ? [d.seller] : role === 'seller' ? [d.buyer] : [d.buyer, d.seller];
  await Promise.all(to.map((u) => notify(u, 'dispute', `New statement on the dispute for order ${d.order.orderNumber}`, null)));
  res.json({ dispute: d });
}));

// ================= Reports (flags) =================
export const reports = Router();
reports.use(protect);
reports.post('/', wrap(async (req, res) => {
  required(req.body, ['targetType', 'target', 'reason']);
  const { targetType, target } = req.body;
  const M = { request: BuyerRequest, product: Product, user: User, order: Order }[targetType];
  if (!M) throw new ApiError(400, 'Invalid report type');
  const doc = await M.findById(target).lean();
  if (!doc) throw new ApiError(404, 'Item not found');
  if (await Report.exists({ target, reporter: req.user._id, status: 'open' })) throw new ApiError(409, 'You already reported this. An admin will review it.');
  await Report.create({ targetType, target, targetTitle: doc.title || doc.name || doc.orderNumber, reporter: req.user._id, reason: req.body.reason, details: req.body.details });
  res.status(201).json({ ok: true });
}));

// ================= Payouts =================
export const payouts = Router();
payouts.use(protect, allow('seller', 'supplier'));

export async function balanceFor(userId) {
  const [agg, paid] = await Promise.all([
    Order.aggregate([{ $match: { seller: userId, status: 'completed' } }, { $group: { _id: null, gross: { $sum: { $ifNull: ['$subtotal', '$total'] } }, commission: { $sum: { $ifNull: ['$commission', 0] } }, n: { $sum: 1 } } }]),
    Payout.aggregate([{ $match: { seller: userId, status: { $in: ['requested', 'paid'] } } }, { $group: { _id: '$status', t: { $sum: '$amount' } } }]),
  ]);
  const gross = agg[0]?.gross || 0; const commission = agg[0]?.commission || 0;
  const paidOut = paid.find((p) => p._id === 'paid')?.t || 0; const requested = paid.find((p) => p._id === 'requested')?.t || 0;
  return { gross, commission, net: gross - commission, paidOut, requested, available: Math.max(0, gross - commission - paidOut - requested), completedOrders: agg[0]?.n || 0 };
}

payouts.get('/', wrap(async (req, res) => {
  const [summary, items, orders] = await Promise.all([
    balanceFor(req.user._id),
    Payout.find({ seller: req.user._id }).sort('-createdAt').limit(50).lean(),
    Order.find({ seller: req.user._id, status: 'completed' }).select('orderNumber subtotal total commission updatedAt item.title').sort('-updatedAt').limit(20).lean(),
  ]);
  res.json({ summary, items, orders });
}));

payouts.post('/', wrap(async (req, res) => {
  const amount = num(req.body.amount, 'Amount', { min: 1 });
  const { available } = await balanceFor(req.user._id);
  if (amount > available) throw new ApiError(400, `You can withdraw up to Rs ${available.toLocaleString('en-PK')}`);
  const p = await Payout.create({ seller: req.user._id, amount });
  const admins = await User.find({ role: 'admin' }).select('_id');
  await Promise.all(admins.map((a) => notify(a._id, 'payout', `Payout request of Rs ${amount.toLocaleString('en-PK')} from ${req.user.businessName || req.user.name}`, '/admin/payouts')));
  res.status(201).json({ payout: p });
}));
