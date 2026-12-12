import mongoose from 'mongoose';
const { Schema } = mongoose;
const oid = (ref, extra = {}) => ({ type: Schema.Types.ObjectId, ref, ...extra });
const opts = { timestamps: true };

const historySchema = new Schema({
  status: String, at: { type: Date, default: Date.now }, by: oid('User'), note: String,
}, { _id: false });

export const REQUEST_STATUSES = ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received', 'ordered', 'completed', 'cancelled'];
export const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'completed', 'cancelled'];

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['buyer', 'seller', 'supplier', 'admin'], required: true, index: true },
  // active = can log in. pending = seller/supplier awaiting admin verification (can log in, flagged). suspended = blocked.
  status: { type: String, enum: ['active', 'pending', 'suspended'], default: 'active', index: true },
  businessName: { type: String, trim: true },
  businessDescription: { type: String, trim: true, maxlength: 1000 },
  address: { type: String, trim: true },
  city: { type: String, trim: true },
}, opts);

const categorySchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  slug: { type: String, required: true, unique: true },
  description: String,
  active: { type: Boolean, default: true },
}, opts);

const productSchema = new Schema({
  seller: oid('User', { required: true, index: true }),
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 4000 },
  category: oid('Category', { required: true, index: true }),
  brand: { type: String, trim: true },
  price: { type: Number, required: true, min: 0 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  lowStockThreshold: { type: Number, default: 5, min: 0 },
  image: String,
  status: { type: String, enum: ['active', 'archived', 'suspended'], default: 'active', index: true },
}, opts);
productSchema.index({ name: 'text', description: 'text', brand: 'text' });

const requestSchema = new Schema({
  buyer: oid('User', { required: true, index: true }),
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, trim: true, maxlength: 4000 },
  category: oid('Category'),
  quantity: { type: Number, required: true, min: 1 },
  budget: { type: Number, min: 0 },
  deliveryCity: { type: String, trim: true },
  image: String,
  status: { type: String, enum: REQUEST_STATUSES, default: 'open', index: true },
  statusHistory: [historySchema],
  acceptedOffer: oid('Offer'),
  order: oid('Order'),
  escalation: {
    seller: oid('User'), note: String, at: Date,
  },
}, opts);
requestSchema.index({ title: 'text', description: 'text' });

const offerSchema = new Schema({
  request: oid('BuyerRequest', { required: true, index: true }),
  seller: oid('User', { required: true, index: true }),
  product: oid('Product'),
  sourcingOffer: oid('SourcingOffer'),
  price: { type: Number, required: true, min: 0 },       // unit price
  quantity: { type: Number, required: true, min: 1 },
  deliveryDays: { type: Number, required: true, min: 0 },
  description: { type: String, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['pending', 'accepted', 'rejected', 'withdrawn'], default: 'pending', index: true },
}, opts);
offerSchema.index({ request: 1, seller: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

const sourcingOfferSchema = new Schema({
  request: oid('BuyerRequest', { required: true, index: true }),
  supplier: oid('User', { required: true, index: true }),
  seller: oid('User', { required: true, index: true }),   // seller who escalated
  price: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
  deliveryDays: { type: Number, required: true, min: 0 },
  description: { type: String, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['pending', 'accepted', 'rejected', 'withdrawn'], default: 'pending', index: true },
  fulfillment: { type: String, enum: ['not_started', 'sourcing', 'shipped', 'delivered'], default: 'not_started' },
}, opts);
sourcingOfferSchema.index({ request: 1, supplier: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

const orderSchema = new Schema({
  orderNumber: { type: String, unique: true, index: true },
  buyer: oid('User', { required: true, index: true }),
  seller: oid('User', { required: true, index: true }),
  request: oid('BuyerRequest', { required: true }),
  offer: oid('Offer', { required: true }),
  // Immutable snapshot of what was accepted.
  item: { title: String, description: String, quantity: Number, unitPrice: Number },
  total: { type: Number, required: true },
  shippingAddress: String,
  status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
  // No payment gateway is connected: seller records payment manually (e.g. cash on delivery / bank transfer).
  paymentStatus: { type: String, enum: ['awaiting_payment', 'paid', 'refunded'], default: 'awaiting_payment' },
  trackingNote: String,
  statusHistory: [historySchema],
}, opts);

const notificationSchema = new Schema({
  user: oid('User', { required: true, index: true }),
  type: String, message: { type: String, required: true }, link: String,
  read: { type: Boolean, default: false },
}, opts);

const settingSchema = new Schema({ key: { type: String, unique: true }, value: Schema.Types.Mixed }, opts);
const auditSchema = new Schema({ actor: oid('User'), action: String, target: String, meta: Schema.Types.Mixed }, opts);

const m = (name, s) => mongoose.models[name] || mongoose.model(name, s);
export const User = m('User', userSchema);
export const Category = m('Category', categorySchema);
export const Product = m('Product', productSchema);
export const BuyerRequest = m('BuyerRequest', requestSchema);
export const Offer = m('Offer', offerSchema);
export const SourcingOffer = m('SourcingOffer', sourcingOfferSchema);
export const Order = m('Order', orderSchema);
export const Notification = m('Notification', notificationSchema);
export const Setting = m('Setting', settingSchema);
export const AuditLog = m('AuditLog', auditSchema);
