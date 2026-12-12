import { Router } from 'express';
import { Order, BuyerRequest, Offer, Product } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { ApiError, wrap, paging, notify, pushHistory } from '../utils/helpers.js';

const r = Router();
r.use(protect);
const sid = (x) => String(x?._id || x);

const SELLER_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'], confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'], shipped: ['delivered'],
};

r.get('/', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query);
  const filter = {};
  if (req.user.role === 'buyer') filter.buyer = req.user._id;
  else if (req.user.role === 'seller') filter.seller = req.user._id;
  else if (req.user.role !== 'admin') throw new ApiError(403, 'Suppliers do not have orders');
  if (req.query.status) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    Order.find(filter).populate('buyer', 'name').populate('seller', 'businessName name').sort('-createdAt').skip(skip).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

async function loadOrder(req) {
  const o = await Order.findById(req.params.id).populate('buyer', 'name email phone').populate('seller', 'businessName name email phone city');
  if (!o) throw new ApiError(404, 'Order not found');
  const ok = req.user.role === 'admin' || sid(o.buyer) === sid(req.user._id) || sid(o.seller) === sid(req.user._id);
  if (!ok) throw new ApiError(403, 'You do not have access to this order');
  return o;
}

r.get('/:id', wrap(async (req, res) => res.json({ order: await loadOrder(req) })));

async function restoreStock(order) {
  const offer = await Offer.findById(order.offer);
  if (offer?.product) await Product.updateOne({ _id: offer.product }, { $inc: { stock: order.item.quantity } });
}
async function cancelOrder(order, actorId, note) {
  const claimed = await Order.findOneAndUpdate({ _id: order._id, status: { $in: ['pending', 'confirmed', 'processing'] } }, { status: 'cancelled' }, { new: true });
  if (!claimed) throw new ApiError(409, 'This order can no longer be cancelled');
  claimed.statusHistory.push({ status: 'cancelled', by: actorId, note, at: new Date() });
  await claimed.save();
  await restoreStock(order);
  await Offer.updateOne({ _id: order.offer }, { status: 'withdrawn' });
  const reqDoc = await BuyerRequest.findById(order.request);
  if (reqDoc && reqDoc.status === 'ordered') {
    reqDoc.status = 'open'; reqDoc.acceptedOffer = undefined; reqDoc.order = undefined;
    pushHistory(reqDoc, 'open', actorId, 'Order cancelled; request reopened for new offers');
    await reqDoc.save();
  }
  return claimed;
}

r.patch('/:id/status', allow('seller'), wrap(async (req, res) => {
  const order = await loadOrder(req);
  if (sid(order.seller) !== sid(req.user._id)) throw new ApiError(403, 'This order belongs to another seller');
  const next = req.body.status;
  if (!(SELLER_TRANSITIONS[order.status] || []).includes(next)) throw new ApiError(409, `Cannot move an order from ${order.status} to ${next}`);
  if (next === 'cancelled') {
    const c = await cancelOrder(order, req.user._id, req.body.note || 'Cancelled by seller');
    await notify(order.buyer._id, 'order_update', `Order ${order.orderNumber} was cancelled by the seller`, `/buyer/orders/${order._id}`);
    return res.json({ order: c });
  }
  const updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status }, { status: next, ...(req.body.trackingNote && { trackingNote: req.body.trackingNote }) }, { new: true });
  if (!updated) throw new ApiError(409, 'Order was updated by someone else. Refresh and try again.');
  updated.statusHistory.push({ status: next, by: req.user._id, note: req.body.note, at: new Date() });
  await updated.save();
  await notify(order.buyer._id, 'order_update', `Order ${order.orderNumber} is now ${next}`, `/buyer/orders/${order._id}`);
  res.json({ order: updated });
}));

r.patch('/:id/payment', allow('seller'), wrap(async (req, res) => {
  const order = await loadOrder(req);
  if (sid(order.seller) !== sid(req.user._id)) throw new ApiError(403, 'This order belongs to another seller');
  if (!['paid', 'awaiting_payment', 'refunded'].includes(req.body.paymentStatus)) throw new ApiError(400, 'Invalid payment status');
  order.paymentStatus = req.body.paymentStatus;
  await order.save();
  await notify(order.buyer._id, 'payment_update', `Payment for ${order.orderNumber} marked ${order.paymentStatus.replace('_', ' ')} by the seller`, `/buyer/orders/${order._id}`);
  res.json({ order });
}));

r.post('/:id/cancel', allow('buyer'), wrap(async (req, res) => {
  const order = await loadOrder(req);
  if (sid(order.buyer) !== sid(req.user._id)) throw new ApiError(403, 'This order belongs to another buyer');
  if (order.status !== 'pending') throw new ApiError(409, 'You can only cancel an order before the seller confirms it');
  const c = await cancelOrder(order, req.user._id, 'Cancelled by buyer');
  await notify(order.seller._id, 'order_update', `Order ${order.orderNumber} was cancelled by the buyer`, `/seller/orders/${order._id}`);
  res.json({ order: c });
}));

r.post('/:id/complete', allow('buyer'), wrap(async (req, res) => {
  const order = await loadOrder(req);
  if (sid(order.buyer) !== sid(req.user._id)) throw new ApiError(403, 'This order belongs to another buyer');
  const c = await Order.findOneAndUpdate({ _id: order._id, status: 'delivered' }, { status: 'completed' }, { new: true });
  if (!c) throw new ApiError(409, 'Only delivered orders can be marked complete');
  c.statusHistory.push({ status: 'completed', by: req.user._id, note: 'Buyer confirmed receipt', at: new Date() });
  await c.save();
  const reqDoc = await BuyerRequest.findById(order.request);
  if (reqDoc) { reqDoc.status = 'completed'; pushHistory(reqDoc, 'completed', req.user._id, 'Order completed'); await reqDoc.save(); }
  await notify(order.seller._id, 'order_update', `Order ${order.orderNumber} was confirmed received`, `/seller/orders/${order._id}`);
  res.json({ order: c });
}));

export default r;
