import { Router } from 'express';
import { Order, BuyerRequest, Offer, Product, SourcingOffer, Dispute, Report } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { ApiError, wrap, paging, notify, pushHistory, required, num } from '../utils/helpers.js';
import { getSettings } from '../utils/settings.js';
import { runTransaction } from '../utils/tx.js';
import { stripeReady, createCheckout, retrieveCheckout, PAYABLE_ONLINE, verifyStripeSignature, webhookSecret } from '../utils/payments.js';
import { env } from '../config/env.js';

const r = Router();
r.use(protect);
const sid = (x) => String(x?._id || x);
export const orderNumber = () => `RQ-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
const ONLINE = ['jazzcash', 'easypaisa', 'card'];
const METHOD_NAME = { jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'Card' };

const SELLER_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'], confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'], shipped: ['out_for_delivery', 'delivered'], out_for_delivery: ['delivered'],
};
const RETURN_DAYS = 7;
const RETURN_REASONS = ['Damaged or defective', 'Wrong item', 'Not as described', 'Missing parts', 'No longer needed', 'Other'];
// Sellers fulfil offer and catalogue orders; suppliers fulfil orders from their accepted supplier offers.
const FULFILLERS = ['seller', 'supplier'];

r.get('/', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query);
  const filter = {};
  if (req.user.role === 'buyer') filter.buyer = req.user._id;
  else if (FULFILLERS.includes(req.user.role)) filter.seller = req.user._id;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.kind) filter.kind = req.query.kind;
  const [items, total] = await Promise.all([
    Order.find(filter).populate('buyer', 'name').populate('seller', 'businessName name').sort('-createdAt').skip(skip).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

// ---- Catalogue checkout: one order per seller, stock reserved atomically, rolled back on failure ----
r.post('/checkout', allow('buyer'), wrap(async (req, res) => {
  required(req.body, ['shippingAddress']);
  const lines = Array.isArray(req.body.items) ? req.body.items : [];
  if (!lines.length) throw new ApiError(400, 'Your cart is empty');
  const method = req.body.paymentMethod || 'cod';
  const settings = await getSettings();
  const live = settings.paymentMode === 'live';
  if (method !== 'cod' && !PAYABLE_ONLINE(settings.paymentMode, live && await stripeReady()).includes(method)) throw new ApiError(400, 'This payment method is not available right now');
  const online = method !== 'cod';

  // merged: total quantity per product (stock is shared by all variants); parsed keeps each cart line.
  const merged = new Map(); const parsed = [];
  for (const l of lines) {
    const q = num(l.quantity, 'Quantity', { min: 1, integer: true });
    merged.set(String(l.product), (merged.get(String(l.product)) || 0) + q);
    parsed.push({ product: String(l.product), quantity: q, variant: l.variant && typeof l.variant === 'object' ? l.variant : {} });
  }
  const products = await Product.find({ _id: { $in: [...merged.keys()] } }).populate('seller', 'status businessName name store.deliveryCities store.deliveryDays');
  const city = String(req.body.city || req.user.city || '').trim().slice(0, 60);
  if (products.length !== merged.size) throw new ApiError(409, 'Some items in your cart are no longer available');
  for (const p of products) {
    if (p.status !== 'active' || p.approval === 'pending' || p.approval === 'rejected' || p.seller?.status === 'suspended') throw new ApiError(409, `${p.name} is no longer available`);
    if (p.stock < merged.get(String(p._id))) throw new ApiError(409, `Only ${p.stock} of ${p.name} left in stock`);
    // Delivery zones: a seller with a city list only delivers to those cities.
    const zones = p.seller?.store?.deliveryCities || [];
    if (zones.length) {
      if (!city) throw new ApiError(400, 'Enter your delivery city');
      if (!zones.some((z) => z.toLowerCase() === city.toLowerCase())) throw new ApiError(409, `${p.seller.businessName || p.seller.name} delivers ${p.name} only to ${zones.join(', ')}. Remove it or change the delivery city.`);
    }
  }
  // Every option group must have a valid choice; the choice is stored as readable text on the order line.
  const byId = new Map(products.map((p) => [String(p._id), p]));
  for (const l of parsed) {
    const p = byId.get(l.product);
    l.label = (p.variants || []).map((g) => {
      const pickd = l.variant[g.name];
      if (!g.options.includes(pickd)) throw new ApiError(400, `Choose a ${g.name.toLowerCase()} for ${p.name}`);
      return `${g.name}: ${pickd}`;
    }).join(' · ') || undefined;
  }

  // Stock reservation and order creation are one ACID transaction on Atlas (replica set). On a standalone
  // MongoDB the same steps run without a session and reserved stock is put back if anything fails.
  const orders = await runTransaction(async (session) => {
    const opt = session ? { session } : {};
    const reserved = [];
    const release = () => (session ? null : Promise.all(reserved.map(([id, q]) => Product.updateOne({ _id: id }, { $inc: { stock: q } }))));
    try {
      for (const p of products) {
        const q = merged.get(String(p._id));
        const ok = await Product.findOneAndUpdate({ _id: p._id, stock: { $gte: q } }, { $inc: { stock: -q } }, opt);
        if (!ok) throw new ApiError(409, `${p.name} just sold out. Update your cart and try again.`);
        reserved.push([p._id, q]);
      }
      const bySeller = new Map();
      for (const l of parsed) {
        const p = byId.get(l.product); const k = sid(p.seller);
        if (!bySeller.has(k)) bySeller.set(k, []);
        const lines2 = bySeller.get(k);
        const same = lines2.find((x) => String(x.product) === l.product && x.variant === l.label);
        if (same) same.quantity += l.quantity;
        else lines2.push({ product: p._id, title: p.name, image: p.image, variant: l.label, quantity: l.quantity, unitPrice: p.price });
      }
      const created = [];
      for (const [seller, items] of bySeller) {
        const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
        const fee = Number(settings.deliveryFee) || 0;
        const title = items.length === 1 ? items[0].title : `${items[0].title} + ${items.length - 1} more`;
        const days = byId.get(String(items[0].product)).seller?.store?.deliveryDays;
        const [o] = await Order.create([{
          orderNumber: orderNumber(), kind: 'product', buyer: req.user._id, seller,
          item: { title, quantity: items.reduce((s, i) => s + i.quantity, 0), unitPrice: items.length === 1 ? items[0].unitPrice : undefined },
          items, subtotal, deliveryFee: fee, total: subtotal + fee, paymentMethod: method, shippingAddress: req.body.shippingAddress,
          deliveryCity: city || undefined,
          ...(Number.isInteger(days) && { estimatedDelivery: new Date(Date.now() + days * 86400000) }),
          ...(online && { payment: { status: 'pending', test: !live } }),
          statusHistory: [{ status: 'pending', by: req.user._id, note: online ? `Order placed from cart, awaiting ${METHOD_NAME[method]} payment` : 'Order placed from cart (cash on delivery)' }],
        }], opt);
        created.push(o);
      }
      return created;
    } catch (e) {
      await release();
      throw e;
    }
  });
  await Promise.all(orders.map((o) => notify(o.seller, 'new_order', `New order ${o.orderNumber}: ${o.item.title}`, `/seller/orders/${o._id}`)));
  res.status(201).json({ orders });
}));

// Marks orders paid once (a repeated confirmation or webhook does nothing the second time).
async function markPaid(orders, ref, { test, by }) {
  for (const o of orders) {
    if (o.payment?.status === 'paid') continue;
    o.payment = { status: 'paid', ref, at: new Date(), test };
    o.paymentStatus = 'paid';
    o.statusHistory.push({ status: o.status, by, note: `Paid with ${METHOD_NAME[o.paymentMethod]} (${test ? 'test mode, ' : ''}ref ${ref})`, at: new Date() });
    await o.save();
    await notify(o.seller, 'payment_update', `Order ${o.orderNumber} was paid with ${METHOD_NAME[o.paymentMethod]}${test ? ' (test mode)' : ''}`, `/seller/orders/${o._id}`);
  }
}
const unpaidOnline = (ids, buyer) => Order.find({ _id: { $in: ids }, buyer, paymentMethod: { $in: ONLINE }, 'payment.status': { $in: ['pending', 'failed'] }, status: { $ne: 'cancelled' } });

// Online payment in test mode: the buyer confirms a simulated success or failure. No money moves and no
// card or wallet details are collected.
r.post('/pay', allow('buyer'), wrap(async (req, res) => {
  const ids = Array.isArray(req.body.orders) ? req.body.orders : [];
  if (!ids.length) throw new ApiError(400, 'No orders to pay');
  const { paymentMode } = await getSettings();
  if (paymentMode !== 'test') throw new ApiError(409, 'Test payments are switched off.');
  const outcome = req.body.outcome === 'failed' ? 'failed' : 'paid';
  const orders = await unpaidOnline(ids, req.user._id);
  if (orders.length !== ids.length) throw new ApiError(409, 'Some of these orders are already paid, cancelled or not paid online');
  const ref = `TEST-${Date.now().toString(36).toUpperCase()}`;
  if (outcome === 'paid') await markPaid(orders, ref, { test: true, by: req.user._id });
  else for (const o of orders) { o.payment = { status: 'failed', at: new Date(), test: true }; await o.save(); }
  res.json({ outcome, ref: outcome === 'paid' ? ref : null, orders });
}));

// Live card payment: create a Stripe Checkout page for these orders and send the buyer there.
const baseUrl = (req) => {
  const origin = req.get('origin');
  return origin && env.clientOrigin.split(',').map((x) => x.trim()).includes(origin) ? origin : `${req.protocol}://${req.get('host')}`;
};
r.post('/pay/stripe', allow('buyer'), wrap(async (req, res) => {
  const ids = Array.isArray(req.body.orders) ? req.body.orders.map(String) : [];
  if (!ids.length) throw new ApiError(400, 'No orders to pay');
  const { paymentMode } = await getSettings();
  if (paymentMode !== 'live' || !(await stripeReady())) throw new ApiError(409, 'Card payments are not available right now');
  const orders = await unpaidOnline(ids, req.user._id);
  if (orders.length !== ids.length) throw new ApiError(409, 'Some of these orders are already paid, cancelled or not paid online');
  try {
    const session = await createCheckout({ orders, email: req.user.email, baseUrl: baseUrl(req) });
    res.json({ url: session.url });
  } catch (e) { throw new ApiError(502, `Could not start the card payment: ${String(e.message).slice(0, 160)}`); }
}));
// After Stripe sends the buyer back: check the session with Stripe (never trust the browser) and record payment.
r.post('/pay/stripe/confirm', allow('buyer'), wrap(async (req, res) => {
  required(req.body, ['sessionId']);
  let session;
  try { session = await retrieveCheckout(String(req.body.sessionId)); } catch (e) { throw new ApiError(502, `Could not check the payment: ${String(e.message).slice(0, 160)}`); }
  const ids = String(session.metadata?.orders || '').split(',').filter(Boolean);
  const all = await Order.find({ _id: { $in: ids }, buyer: req.user._id });
  if (!ids.length || all.length !== ids.length) throw new ApiError(404, 'These orders were not found');
  if (session.payment_status !== 'paid') return res.json({ outcome: 'failed', orders: all });
  await markPaid(all.filter((o) => o.paymentMethod === 'card'), session.payment_intent || session.id, { test: false, by: req.user._id });
  res.json({ outcome: 'paid', ref: session.payment_intent || session.id, orders: await Order.find({ _id: { $in: ids } }) });
}));

// Stripe webhook (Admin sets the signing secret): records payment even if the buyer closes the tab.
// Mounted in app.js with a raw body, before the JSON parser.
export async function stripeWebhook(req, res) {
  try {
    const secret = await webhookSecret();
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    if (!secret || !verifyStripeSignature(raw, req.get('stripe-signature'), secret)) return res.status(400).json({ message: 'Invalid signature' });
    const event = JSON.parse(raw);
    const s = event.data?.object;
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type) && s?.payment_status === 'paid') {
      const ids = String(s.metadata?.orders || '').split(',').filter(Boolean);
      const orders = await Order.find({ _id: { $in: ids }, paymentMethod: 'card' });
      await markPaid(orders, s.payment_intent || s.id, { test: false, by: orders[0]?.buyer });
    }
    res.json({ received: true });
  } catch (e) { console.error('stripe webhook', e.message); res.status(500).json({ message: 'Webhook failed' }); }
}

async function loadOrder(req) {
  const o = await Order.findById(req.params.id).populate('buyer', 'name email phone').populate('seller', 'businessName name email phone city role');
  if (!o) throw new ApiError(404, 'Order not found');
  const ok = req.user.role === 'admin' || sid(o.buyer) === sid(req.user._id) || sid(o.seller) === sid(req.user._id);
  if (!ok) throw new ApiError(403, 'You do not have access to this order');
  return o;
}

r.get('/:id', wrap(async (req, res) => {
  const order = await loadOrder(req);
  const dispute = await Dispute.findOne({ order: order._id }).populate('entries.by', 'name businessName role').lean();
  res.json({ order, dispute });
}));

async function restoreStock(order) {
  if (order.kind === 'product') {
    await Promise.all((order.items || []).map((i) => Product.updateOne({ _id: i.product }, { $inc: { stock: i.quantity } })));
    return;
  }
  if (!order.offer) return;
  const offer = await Offer.findById(order.offer);
  if (offer?.product) await Product.updateOne({ _id: offer.product }, { $inc: { stock: order.item.quantity } });
}
async function cancelOrder(order, actorId, note) {
  const claimed = await Order.findOneAndUpdate({ _id: order._id, status: { $in: ['pending', 'confirmed', 'processing'] } }, { status: 'cancelled' }, { new: true });
  if (!claimed) throw new ApiError(409, 'This order can no longer be cancelled');
  claimed.statusHistory.push({ status: 'cancelled', by: actorId, note, at: new Date() });
  await claimed.save();
  await restoreStock(order);
  if (!order.request) return claimed;
  const reqDoc = await BuyerRequest.findById(order.request);
  // Only the request's main order reopens it; a group member's own order does not.
  if (reqDoc && reqDoc.status === 'ordered' && sid(reqDoc.order) === sid(order._id)) {
    if (order.offer) await Offer.updateOne({ _id: order.offer }, { status: 'withdrawn' });
    if (order.sourcingOffer) await SourcingOffer.updateOne({ _id: order.sourcingOffer }, { status: 'withdrawn' });
    reqDoc.status = 'open'; reqDoc.acceptedOffer = undefined; reqDoc.order = undefined;
    pushHistory(reqDoc, 'open', actorId, 'Order cancelled; request reopened for new offers');
    await reqDoc.save();
  } else if (reqDoc) {
    const p = reqDoc.participants.find((x) => sid(x.order) === sid(order._id));
    if (p) { p.order = undefined; await reqDoc.save(); }
  }
  return claimed;
}

const ownFulfilment = (order, user) => { if (sid(order.seller) !== sid(user._id)) throw new ApiError(403, 'This order belongs to another seller'); };

r.patch('/:id/status', allow(...FULFILLERS), wrap(async (req, res) => {
  const order = await loadOrder(req);
  ownFulfilment(order, req.user);
  const next = req.body.status;
  if (!(SELLER_TRANSITIONS[order.status] || []).includes(next)) throw new ApiError(409, `Cannot move an order from ${order.status} to ${next}`);
  if (next === 'cancelled') {
    const c = await cancelOrder(order, req.user._id, req.body.note || 'Cancelled by seller');
    await notify(order.buyer._id, 'order_update', `Order ${order.orderNumber} was cancelled by the seller`, `/buyer/orders/${order._id}`);
    return res.json({ order: c });
  }
  const trackingUrl = String(req.body.trackingUrl || '').trim();
  if (trackingUrl && !/^https?:\/\/\S+$/i.test(trackingUrl)) throw new ApiError(400, 'Tracking link must start with http:// or https://');
  const courier = String(req.body.courier || '').trim().slice(0, 60);
  const updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status }, { status: next, ...(req.body.trackingNote && { trackingNote: req.body.trackingNote }), ...(trackingUrl && { trackingUrl: trackingUrl.slice(0, 500) }), ...(courier && { courier }) }, { new: true });
  if (!updated) throw new ApiError(409, 'Order was updated by someone else. Refresh and try again.');
  updated.statusHistory.push({ status: next, by: req.user._id, note: req.body.note, at: new Date() });
  await updated.save();
  if (order.sourcingOffer && ['shipped', 'out_for_delivery', 'delivered'].includes(next)) await SourcingOffer.updateOne({ _id: order.sourcingOffer }, { fulfillment: next });
  await notify(order.buyer._id, 'order_update', `Order ${order.orderNumber} is now ${next.replace(/_/g, ' ')}`, `/buyer/orders/${order._id}`);
  res.json({ order: updated });
}));

r.patch('/:id/payment', allow(...FULFILLERS), wrap(async (req, res) => {
  const order = await loadOrder(req);
  ownFulfilment(order, req.user);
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
  await notify(order.seller._id, 'order_update', `Order ${order.orderNumber} was cancelled by the buyer`, `/${order.seller.role || 'seller'}/orders/${order._id}`);
  // System flag: many cancellations in a day can signal abuse. An admin reviews it; it is not a confirmed violation.
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const recent = await Order.countDocuments({ buyer: req.user._id, status: 'cancelled', updatedAt: { $gte: since } });
  if (recent >= 3 && !(await Report.exists({ target: req.user._id, source: 'system', status: 'open' }))) {
    await Report.create({ targetType: 'user', target: req.user._id, targetTitle: req.user.name, source: 'system', reason: 'Frequent order cancellations', details: `${recent} orders cancelled by this buyer in the last 24 hours.` });
  }
  res.json({ order: c });
}));

r.post('/:id/complete', allow('buyer'), wrap(async (req, res) => {
  const order = await loadOrder(req);
  if (sid(order.buyer) !== sid(req.user._id)) throw new ApiError(403, 'This order belongs to another buyer');
  const { commissionRate } = await getSettings();
  const commission = Math.round(((order.subtotal ?? order.total) * (Number(commissionRate) || 0)) / 100);
  if (['requested', 'approved'].includes(order.returnRequest?.status)) throw new ApiError(409, 'This order has an open return request');
  const c = await Order.findOneAndUpdate({ _id: order._id, status: 'delivered' }, { status: 'completed', commission }, { new: true });
  if (!c) throw new ApiError(409, 'Only delivered orders can be marked complete');
  c.statusHistory.push({ status: 'completed', by: req.user._id, note: 'Buyer confirmed receipt', at: new Date() });
  await c.save();
  if (order.request) {
    const reqDoc = await BuyerRequest.findById(order.request);
    if (reqDoc && sid(reqDoc.order) === sid(order._id)) { reqDoc.status = 'completed'; pushHistory(reqDoc, 'completed', req.user._id, 'Order completed'); await reqDoc.save(); }
  }
  if (order.sourcingOffer) await SourcingOffer.updateOne({ _id: order.sourcingOffer }, { fulfillment: 'delivered' });
  await notify(order.seller._id, 'order_update', `Order ${order.orderNumber} was confirmed received`, `/${order.seller.role || 'seller'}/orders/${order._id}`);
  res.json({ order: c });
}));

// ---- Returns and refunds ----
const deliveredAt = (o) => [...(o.statusHistory || [])].reverse().find((h) => h.status === 'delivered')?.at || o.updatedAt;

r.post('/:id/return', allow('buyer'), wrap(async (req, res) => {
  const order = await loadOrder(req);
  if (sid(order.buyer) !== sid(req.user._id)) throw new ApiError(403, 'This order belongs to another buyer');
  if (!['delivered', 'completed'].includes(order.status)) throw new ApiError(409, 'You can ask for a return after the order is delivered');
  if (order.returnRequest?.status) throw new ApiError(409, 'A return was already requested for this order');
  if (Date.now() - new Date(deliveredAt(order)).getTime() > RETURN_DAYS * 86400000) throw new ApiError(409, `Returns are accepted within ${RETURN_DAYS} days of delivery. Open a dispute instead.`);
  if (!RETURN_REASONS.includes(req.body.reason)) throw new ApiError(400, 'Choose a reason for the return');
  const now = new Date();
  const kind = req.body.kind === 'exchange' ? 'exchange' : 'return';
  order.returnRequest = { kind, status: 'requested', reason: req.body.reason, details: String(req.body.details || '').trim().slice(0, 2000), requestedAt: now, updatedAt: now };
  order.statusHistory.push({ status: order.status, by: req.user._id, note: `${kind === 'exchange' ? 'Exchange' : 'Return'} requested: ${req.body.reason}`, at: now });
  await order.save();
  await notify(order.seller._id, 'order_update', `${kind === 'exchange' ? 'Exchange' : 'Return'} requested for order ${order.orderNumber}`, `/${order.seller.role || 'seller'}/orders/${order._id}`);
  res.json({ order });
}));

// Seller: approve or reject the request, then confirm the item came back and the buyer was refunded.
r.patch('/:id/return', allow(...FULFILLERS), wrap(async (req, res) => {
  const order = await loadOrder(req);
  ownFulfilment(order, req.user);
  const rr = order.returnRequest; const { action } = req.body; const note = String(req.body.note || '').trim().slice(0, 1000);
  const now = new Date();
  if (action === 'approve' && rr?.status === 'requested') {
    rr.status = 'approved'; rr.response = note || undefined;
    order.statusHistory.push({ status: order.status, by: req.user._id, note: 'Return approved. Buyer to send the item back.', at: now });
  } else if (action === 'reject' && rr?.status === 'requested') {
    if (!note) throw new ApiError(400, 'Give the buyer a reason');
    rr.status = 'rejected'; rr.response = note;
    order.statusHistory.push({ status: order.status, by: req.user._id, note: `Return declined: ${note}`, at: now });
  } else if (action === 'exchange' && rr?.status === 'approved' && rr.kind === 'exchange') {
    // Exchange: the item came back and a replacement was sent. No refund; the order stays delivered.
    const claimed = await Order.findOneAndUpdate({ _id: order._id, 'returnRequest.status': 'approved' }, { 'returnRequest.status': 'exchanged' });
    if (!claimed) throw new ApiError(409, 'Order was updated by someone else. Refresh and try again.');
    rr.status = 'exchanged'; if (note) rr.response = note;
    order.statusHistory.push({ status: order.status, by: req.user._id, note: `Item received back and a replacement was sent${note ? `: ${note}` : ''}.`, at: now });
  } else if (action === 'refund' && rr?.status === 'approved' && rr.kind !== 'exchange') {
    const claimed = await Order.findOneAndUpdate({ _id: order._id, 'returnRequest.status': 'approved' }, { 'returnRequest.status': 'refunded' });
    if (!claimed) throw new ApiError(409, 'Order was updated by someone else. Refresh and try again.');
    rr.status = 'refunded'; rr.refundAmount = order.total; if (note) rr.response = note;
    order.status = 'returned'; order.commission = 0; order.paymentStatus = 'refunded';
    order.statusHistory.push({ status: 'returned', by: req.user._id, note: `Item received back. Refund of Rs ${order.total.toLocaleString('en-PK')} recorded.`, at: now });
    // Returned catalogue items go back into stock.
    await Promise.all((order.items || []).filter((i) => i.product).map((i) => Product.updateOne({ _id: i.product }, { $inc: { stock: i.quantity } })));
  } else throw new ApiError(409, 'This action is not available for the return right now');
  rr.updatedAt = now;
  await order.save();
  const msg = { approve: 'was approved. Send the item back to the seller.', reject: 'was declined by the seller.', refund: 'is complete and your refund was recorded.', exchange: 'is complete: the seller sent a replacement.' }[action];
  await notify(order.buyer._id, 'order_update', `Your ${rr.kind === 'exchange' ? 'exchange' : 'return'} for order ${order.orderNumber} ${msg}`, `/buyer/orders/${order._id}`);
  res.json({ order });
}));

export default r;
