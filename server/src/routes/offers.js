import { Router } from 'express';
import { runTransaction } from '../utils/tx.js';
import { BuyerRequest, Offer, SourcingOffer, Order, Product } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { ApiError, wrap, required, num, notify, pushHistory } from '../utils/helpers.js';
import { orderNumber as newOrderNumber } from './orders.js';

const r = Router();
r.use(protect);
const sid = (x) => String(x?._id || x);
const OPEN_STATES = ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'];

// ---- Seller: my offers ----
r.get('/mine', allow('seller'), wrap(async (req, res) => {
  const items = await Offer.find({ seller: req.user._id }).populate('request', 'title status quantity budget').populate('product', 'name').sort('-createdAt').lean();
  res.json({ items });
}));

async function ownOffer(req) {
  const o = await Offer.findById(req.params.id);
  if (!o) throw new ApiError(404, 'Offer not found');
  if (sid(o.seller) !== sid(req.user._id)) throw new ApiError(403, 'This offer belongs to another seller');
  return o;
}

r.patch('/:id', allow('seller'), wrap(async (req, res) => {
  const o = await ownOffer(req);
  if (o.status !== 'pending') throw new ApiError(409, 'Only pending offers can be edited');
  if (req.body.price !== undefined) o.price = num(req.body.price, 'Price');
  if (req.body.quantity !== undefined) o.quantity = num(req.body.quantity, 'Quantity', { min: 1, integer: true });
  if (req.body.deliveryDays !== undefined) o.deliveryDays = num(req.body.deliveryDays, 'Delivery days', { integer: true });
  if (req.body.description !== undefined) o.description = String(req.body.description).slice(0, 2000);
  o.edited = true;
  await o.save();
  const reqDoc = await BuyerRequest.findById(o.request).select('buyer title');
  if (reqDoc) await notify(reqDoc.buyer, 'new_offer', `${req.user.businessName || req.user.name} updated their offer on "${reqDoc.title}"`, `/buyer/requests/${reqDoc._id}`);
  res.json({ offer: o });
}));

r.post('/:id/withdraw', allow('seller'), wrap(async (req, res) => {
  const o = await ownOffer(req);
  const claimed = await Offer.findOneAndUpdate({ _id: o._id, status: 'pending' }, { status: 'withdrawn' }, { new: true });
  if (!claimed) throw new ApiError(409, 'Only pending offers can be withdrawn');
  const left = await Offer.exists({ request: o.request, status: 'pending' });
  if (!left) await BuyerRequest.updateOne({ _id: o.request, status: 'offers_received' }, { status: 'open' });
  res.json({ offer: claimed });
}));

// ---- Buyer decisions ----
async function loadForBuyer(req) {
  const offer = await Offer.findById(req.params.id);
  if (!offer) throw new ApiError(404, 'Offer not found');
  const request = await BuyerRequest.findById(offer.request);
  if (!request || sid(request.buyer) !== sid(req.user._id)) throw new ApiError(403, 'This offer is not on one of your requests');
  return { offer, request };
}

r.post('/:id/reject', allow('buyer'), wrap(async (req, res) => {
  const { offer, request } = await loadForBuyer(req);
  const claimed = await Offer.findOneAndUpdate({ _id: offer._id, status: 'pending' }, { status: 'rejected' }, { new: true });
  if (!claimed) throw new ApiError(409, 'This offer is no longer pending');
  await notify(offer.seller, 'offer_rejected', `Your offer on "${request.title}" was declined`, '/seller/offers');
  res.json({ offer: claimed });
}));

// Accept = claim offer + claim request + reserve stock + create order, as one ACID transaction on Atlas
// (replica set). On a standalone MongoDB each step is an atomic conditional update and earlier steps are
// rolled back by hand if a later one fails.
r.post('/:id/accept', allow('buyer'), wrap(async (req, res) => {
  required(req.body, ['shippingAddress']);
  const { offer, request } = await loadForBuyer(req);
  if (!OPEN_STATES.includes(request.status)) throw new ApiError(409, 'This request is no longer open');
  const prevStatus = request.status;

  const { order, others } = await runTransaction(async (session) => {
    const opt = session ? { session } : {};
    const claimedOffer = await Offer.findOneAndUpdate({ _id: offer._id, status: 'pending' }, { status: 'accepted' }, { new: true, ...opt });
    if (!claimedOffer) throw new ApiError(409, 'This offer is no longer pending');
    const claimedReq = await BuyerRequest.findOneAndUpdate({ _id: request._id, status: { $in: OPEN_STATES } }, { status: 'ordered', acceptedOffer: offer._id }, { new: true, ...opt });
    const rollback = async (reserved) => {
      if (session) return; // the transaction is aborted instead
      await Offer.updateOne({ _id: offer._id }, { status: 'pending' });
      if (claimedReq) await BuyerRequest.updateOne({ _id: request._id }, { status: prevStatus, $unset: { acceptedOffer: 1 } });
      if (reserved) await Product.updateOne({ _id: offer.product }, { $inc: { stock: offer.quantity } });
    };
    if (!claimedReq) { await rollback(false); throw new ApiError(409, 'This request was just updated. Refresh and try again.'); }

    let reserved = false;
    try {
      if (offer.product) {
        const p = await Product.findOneAndUpdate({ _id: offer.product, status: 'active', stock: { $gte: offer.quantity } }, { $inc: { stock: -offer.quantity } }, opt);
        if (!p) { await rollback(false); throw new ApiError(409, 'The seller no longer has enough stock for this offer'); }
        reserved = true;
      }
      const orderNumber = newOrderNumber();
      const [created] = await Order.create([{
        orderNumber, kind: 'offer', subtotal: offer.price * offer.quantity, buyer: request.buyer, seller: offer.seller, request: request._id, offer: offer._id,
        item: { title: request.title, description: offer.description, quantity: offer.quantity, unitPrice: offer.price },
        total: offer.price * offer.quantity, shippingAddress: req.body.shippingAddress,
        statusHistory: [{ status: 'pending', by: req.user._id, note: 'Order created from accepted offer' }],
      }], opt);
      const fresh = await BuyerRequest.findById(request._id).session(session || null);
      fresh.order = created._id;
      pushHistory(fresh, 'ordered', req.user._id, `Accepted offer; order ${orderNumber} created`);
      await fresh.save(opt);
      const rest = await Offer.find({ request: request._id, status: 'pending' }, null, opt);
      await Offer.updateMany({ request: request._id, status: 'pending' }, { status: 'rejected' }, opt);
      await SourcingOffer.updateMany({ request: request._id, status: 'pending' }, { status: 'rejected' }, opt);
      return { order: created, others: rest };
    } catch (e) {
      if (!(e instanceof ApiError)) await rollback(reserved);
      throw e;
    }
  });
  // Notifications only after the transaction has committed.
  await notify(offer.seller, 'offer_accepted', `Your offer on "${request.title}" was accepted. Order ${order.orderNumber}`, `/seller/orders/${order._id}`);
  await Promise.all(others.map((o) => notify(o.seller, 'offer_rejected', `Another offer was chosen for "${request.title}"`, '/seller/offers')));
  res.status(201).json({ order });
}));

// ---- Sourcing offers: supplier + escalating seller actions ----
export const sourcing = Router();
sourcing.use(protect);

sourcing.get('/mine', allow('supplier'), wrap(async (req, res) => {
  const items = await SourcingOffer.find({ supplier: req.user._id }).populate('request', 'title status quantity budget deliveryCity').sort('-createdAt').lean();
  res.json({ items });
}));

sourcing.post('/:id/withdraw', allow('supplier'), wrap(async (req, res) => {
  const o = await SourcingOffer.findOneAndUpdate({ _id: req.params.id, supplier: req.user._id, status: 'pending' }, { status: 'withdrawn' }, { new: true });
  if (!o) throw new ApiError(409, 'Only your pending offers can be withdrawn');
  res.json({ offer: o });
}));

sourcing.patch('/:id/fulfillment', allow('supplier'), wrap(async (req, res) => {
  const order = ['sourcing', 'shipped', 'delivered'];
  const next = req.body.fulfillment;
  if (!order.includes(next)) throw new ApiError(400, 'Invalid fulfillment status');
  const o = await SourcingOffer.findOne({ _id: req.params.id, supplier: req.user._id, status: 'accepted' });
  if (!o) throw new ApiError(404, 'Accepted sourcing offer not found');
  if (order.indexOf(next) < order.indexOf(o.fulfillment)) throw new ApiError(409, 'Fulfillment cannot move backwards');
  o.fulfillment = next; await o.save();
  await notify(o.seller, 'sourcing_update', `Supplier marked sourcing as "${next}"`, `/seller/escalations/${o.request}`);
  res.json({ offer: o });
}));

async function sellerSourcing(req) {
  const o = await SourcingOffer.findById(req.params.id);
  if (!o) throw new ApiError(404, 'Sourcing offer not found');
  if (sid(o.seller) !== sid(req.user._id)) throw new ApiError(403, 'Only the escalating seller can decide on this offer');
  return o;
}

sourcing.post('/:id/select', allow('seller'), wrap(async (req, res) => {
  const o = await sellerSourcing(req);
  const claimed = await SourcingOffer.findOneAndUpdate({ _id: o._id, status: 'pending' }, { status: 'accepted', fulfillment: 'sourcing' }, { new: true });
  if (!claimed) throw new ApiError(409, 'This sourcing offer is no longer pending');
  const rejected = await SourcingOffer.find({ request: o.request, status: 'pending' });
  await SourcingOffer.updateMany({ request: o.request, status: 'pending' }, { status: 'rejected' });
  const request = await BuyerRequest.findById(o.request);
  if (request && ['supplier_sourcing', 'supplier_offers_received'].includes(request.status)) {
    const hasOffers = await Offer.exists({ request: request._id, status: 'pending' });
    request.status = hasOffers ? 'offers_received' : 'open';
    pushHistory(request, request.status, req.user._id, 'Supplier selected; seller can now submit an offer to the buyer');
    await request.save();
  }
  await notify(o.supplier, 'sourcing_accepted', 'Your sourcing offer was selected', '/supplier/offers');
  await Promise.all(rejected.map((x) => notify(x.supplier, 'sourcing_rejected', 'Another supplier was selected', '/supplier/offers')));
  res.json({ offer: claimed });
}));

sourcing.post('/:id/reject', allow('seller'), wrap(async (req, res) => {
  const o = await sellerSourcing(req);
  const claimed = await SourcingOffer.findOneAndUpdate({ _id: o._id, status: 'pending' }, { status: 'rejected' }, { new: true });
  if (!claimed) throw new ApiError(409, 'This sourcing offer is no longer pending');
  await notify(o.supplier, 'sourcing_rejected', 'Your sourcing offer was declined', '/supplier/offers');
  res.json({ offer: claimed });
}));

// Buyer accepts a supplier offer directly (requests that escalated automatically, with no escalating seller).
// The supplier then fulfils the order like a seller.
sourcing.post('/:id/accept', allow('buyer'), wrap(async (req, res) => {
  required(req.body, ['shippingAddress']);
  const so = await SourcingOffer.findById(req.params.id);
  if (!so) throw new ApiError(404, 'Supplier offer not found');
  const request = await BuyerRequest.findById(so.request);
  if (!request || sid(request.buyer) !== sid(req.user._id)) throw new ApiError(403, 'This offer is not on one of your requests');
  if (request.escalation?.seller) throw new ApiError(409, 'A seller is handling sourcing for this request');
  const claimed = await SourcingOffer.findOneAndUpdate({ _id: so._id, status: 'pending' }, { status: 'accepted', fulfillment: 'sourcing' }, { new: true });
  if (!claimed) throw new ApiError(409, 'This supplier offer is no longer pending');
  const prev = request.status;
  const claimedReq = await BuyerRequest.findOneAndUpdate({ _id: request._id, status: { $in: OPEN_STATES } }, { status: 'ordered' }, { new: true });
  if (!claimedReq) { await SourcingOffer.updateOne({ _id: so._id }, { status: 'pending' }); throw new ApiError(409, 'This request is no longer open'); }
  try {
    const order = await Order.create({
      orderNumber: newOrderNumber(), kind: 'sourcing', buyer: request.buyer, seller: so.supplier, request: request._id, sourcingOffer: so._id,
      item: { title: request.title, description: so.description, quantity: so.quantity, unitPrice: so.price },
      subtotal: so.price * so.quantity, total: so.price * so.quantity, shippingAddress: req.body.shippingAddress,
      statusHistory: [{ status: 'pending', by: req.user._id, note: 'Order created from accepted supplier offer' }],
    });
    claimedReq.order = order._id;
    pushHistory(claimedReq, 'ordered', req.user._id, `Accepted supplier offer; order ${order.orderNumber} created`);
    await claimedReq.save();
    const others = await SourcingOffer.find({ request: request._id, status: 'pending' });
    await SourcingOffer.updateMany({ request: request._id, status: 'pending' }, { status: 'rejected' });
    await Offer.updateMany({ request: request._id, status: 'pending' }, { status: 'rejected' });
    await notify(so.supplier, 'offer_accepted', `Your offer on "${request.title}" was accepted. Order ${order.orderNumber}`, `/supplier/orders/${order._id}`);
    await Promise.all(others.map((o) => notify(o.supplier, 'sourcing_rejected', `Another offer was chosen for "${request.title}"`, '/supplier/offers')));
    res.status(201).json({ order });
  } catch (e) {
    await SourcingOffer.updateOne({ _id: so._id }, { status: 'pending' });
    await BuyerRequest.updateOne({ _id: request._id }, { status: prev });
    throw e;
  }
}));

// Accepted sourcing offers for a request (used by seller when composing the buyer offer).
sourcing.get('/accepted/mine', allow('seller'), wrap(async (req, res) => {
  const items = await SourcingOffer.find({ seller: req.user._id, status: 'accepted' }).populate('supplier', 'businessName').populate('request', 'title').lean();
  res.json({ items });
}));

export default r;
