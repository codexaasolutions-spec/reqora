import mongoose from 'mongoose';
const { Schema } = mongoose;
const oid = (ref, extra = {}) => ({ type: Schema.Types.ObjectId, ref, ...extra });
const opts = { timestamps: true };

const historySchema = new Schema({
  status: String, at: { type: Date, default: Date.now }, by: oid('User'), note: String,
}, { _id: false });

export const REQUEST_STATUSES = ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received', 'ordered', 'completed', 'cancelled', 'expired'];
export const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'completed', 'cancelled', 'returned'];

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
  // Seller storefront look: logo, cover banner and a one-line tagline.
  store: {
    logo: String, banner: String, tagline: { type: String, trim: true, maxlength: 140 },
    // Delivery zones: cities this seller delivers to (empty = all of Pakistan) and the usual delivery time.
    deliveryCities: [{ type: String, trim: true, maxlength: 60 }],
    deliveryDays: { type: Number, min: 0, max: 60 },
  },
  address: { type: String, trim: true },
  city: { type: String, trim: true },
  // Which notification categories the user receives. Account and security notices are always sent.
  notifyPrefs: {
    requests: { type: Boolean, default: true }, offers: { type: Boolean, default: true },
    orders: { type: Boolean, default: true }, messages: { type: Boolean, default: true },
    email: { type: Boolean, default: true },   // also send important notifications by email (when email is set up by admin)
    push: { type: Boolean, default: true },    // browser push on devices where the user turned it on
    sms: { type: Boolean, default: false },    // SMS for orders and payments (opt-in: SMS costs the platform money)
  },
}, opts);

const categorySchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  slug: { type: String, required: true, unique: true },
  description: String,
  parent: oid('Category', { index: true }),   // set for a subcategory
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
  gallery: [String],   // up to 5 extra photos shown as thumbnails on the product page
  sku: { type: String, trim: true, maxlength: 60 },
  condition: { type: String, enum: ['new', 'used', 'refurbished'], default: 'new' },
  // Option groups the buyer picks from, e.g. { name: 'Colour', options: ['Black', 'Blue'] }. Price and stock are shared.
  variants: [new Schema({ name: { type: String, trim: true, maxlength: 40 }, options: [{ type: String, trim: true, maxlength: 40 }] }, { _id: false })],
  specs: [new Schema({ label: { type: String, trim: true, maxlength: 60 }, value: { type: String, trim: true, maxlength: 200 } }, { _id: false })],
  returnPolicy: { type: String, trim: true, maxlength: 600 },
  status: { type: String, enum: ['active', 'archived', 'suspended'], default: 'active', index: true },
  // Listing review by an admin. Products created before approvals existed have no value and count as approved.
  approval: { type: String, enum: ['pending', 'approved', 'rejected'], index: true },
  rejectionReason: String,
  rating: { avg: { type: Number, default: 0 }, count: { type: Number, default: 0 } },
  embedding: { type: [Number], select: false },   // sentence embedding for semantic search (AI service)
}, opts);
productSchema.index({ name: 'text', description: 'text', brand: 'text' });

const requestSchema = new Schema({
  buyer: oid('User', { required: true, index: true }),
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, trim: true, maxlength: 4000 },
  category: oid('Category'),
  quantity: { type: Number, required: true, min: 1 },
  budget: { type: Number, min: 0 },            // maximum budget
  minBudget: { type: Number, min: 0 },
  brand: { type: String, trim: true, maxlength: 80 },
  condition: { type: String, enum: ['any', 'new', 'used', 'refurbished'], default: 'any' },
  specs: { type: String, trim: true, maxlength: 2000 },
  deliveryCity: { type: String, trim: true },
  image: String,
  status: { type: String, enum: REQUEST_STATUSES, default: 'open', index: true },
  statusHistory: [historySchema],
  acceptedOffer: oid('Offer'),
  order: oid('Order'),
  escalation: {
    seller: oid('User'), note: String, at: Date, auto: Boolean,
  },
  expiresAt: Date,
  // Normalised keywords used for seller matching (AI-normalised when configured, otherwise raw words).
  matching: { keywords: [String], scoredAt: Date },
  // Buyer asked to be alerted when a matching product is listed.
  alert: { type: Boolean, default: false },
  // Group buying: other buyers who join with their own quantity; each places and pays for their own order.
  participants: [new Schema({ buyer: oid('User'), quantity: { type: Number, min: 1 }, at: { type: Date, default: Date.now }, order: oid('Order') }, { _id: false })],
  savedBy: [oid('User')],
  declinedBy: [oid('User')],
  embedding: { type: [Number], select: false },   // sentence embedding for semantic matching (AI service)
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
  edited: Boolean,   // seller changed the terms after sending it
}, opts);
offerSchema.index({ request: 1, seller: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

const sourcingOfferSchema = new Schema({
  request: oid('BuyerRequest', { required: true, index: true }),
  supplier: oid('User', { required: true, index: true }),
  seller: oid('User', { index: true }),   // seller who escalated (empty when the request escalated automatically)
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
  // offer = accepted seller offer, sourcing = accepted supplier offer, product = bought from the catalogue.
  kind: { type: String, enum: ['offer', 'sourcing', 'product'], default: 'offer' },
  request: oid('BuyerRequest'),
  offer: oid('Offer'),
  sourcingOffer: oid('SourcingOffer'),
  // Immutable snapshot of what was bought.
  item: { title: String, description: String, quantity: Number, unitPrice: Number },
  items: [new Schema({ product: oid('Product'), title: String, image: String, variant: String, quantity: Number, unitPrice: Number, reviewed: { type: Boolean, default: false } }, { _id: false })],
  subtotal: Number,
  deliveryFee: { type: Number, default: 0 },
  total: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['cod', 'jazzcash', 'easypaisa', 'card'], default: 'cod' },
  // Online payment attempt (JazzCash / Easypaisa / card). Cash on delivery orders leave this empty.
  payment: { status: { type: String, enum: ['pending', 'paid', 'failed'] }, ref: String, at: Date, test: Boolean },
  commission: Number,
  reviewed: { type: Boolean, default: false },
  shippingAddress: String,
  status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
  // No payment gateway is connected: seller records payment manually (e.g. cash on delivery / bank transfer).
  paymentStatus: { type: String, enum: ['awaiting_payment', 'paid', 'refunded'], default: 'awaiting_payment' },
  trackingNote: String,
  courier: { type: String, trim: true, maxlength: 60 },
  deliveryCity: { type: String, trim: true, maxlength: 60 },
  estimatedDelivery: Date,   // from the seller's usual delivery time (an estimate, not a promise)
  trackingUrl: { type: String, trim: true, maxlength: 500 },
  // Buyer return or exchange after delivery: requested -> approved (buyer sends it back) -> refunded | exchanged, or rejected.
  returnRequest: {
    kind: { type: String, enum: ['return', 'exchange'], default: 'return' },
    status: { type: String, enum: ['requested', 'approved', 'rejected', 'refunded', 'exchanged'] },
    reason: String, details: { type: String, maxlength: 2000 }, response: { type: String, maxlength: 1000 },
    refundAmount: Number, requestedAt: Date, updatedAt: Date,
  },
  statusHistory: [historySchema],
}, opts);

const notificationSchema = new Schema({
  user: oid('User', { required: true, index: true }),
  type: String, message: { type: String, required: true }, link: String,
  read: { type: Boolean, default: false },
}, opts);

const reviewSchema = new Schema({
  product: oid('Product', { index: true }), seller: oid('User', { required: true, index: true }), buyer: oid('User', { required: true }),
  order: oid('Order', { required: true }),
  rating: { type: Number, required: true, min: 1, max: 5 }, comment: { type: String, trim: true, maxlength: 2000 },
  sellerReply: { type: String, trim: true, maxlength: 1000 },
}, opts);
reviewSchema.index({ order: 1, product: 1 }, { unique: true });

const conversationSchema = new Schema({
  participants: [oid('User', { index: true })],
  // What the chat is about: a product, an offer, a supplier offer or an order.
  context: { kind: { type: String, enum: ['product', 'offer', 'sourcing', 'order'] }, ref: Schema.Types.ObjectId, title: String, link: String },
  lastText: String, lastAt: { type: Date, default: Date.now, index: true },
}, opts);
conversationSchema.index({ participants: 1, 'context.kind': 1, 'context.ref': 1 });
const messageSchema = new Schema({
  conversation: oid('Conversation', { required: true, index: true }), sender: oid('User', { required: true }),
  text: { type: String, trim: true, maxlength: 4000 }, image: String, read: { type: Boolean, default: false },
}, opts);

const disputeSchema = new Schema({
  order: oid('Order', { required: true, unique: true }), buyer: oid('User', { required: true, index: true }), seller: oid('User', { required: true, index: true }),
  reason: { type: String, required: true, trim: true, maxlength: 200 },
  status: { type: String, enum: ['open', 'under_review', 'resolved_buyer', 'resolved_seller', 'closed'], default: 'open', index: true },
  entries: [new Schema({ by: oid('User'), role: String, text: String, image: String, at: { type: Date, default: Date.now } }, { _id: false })],
  resolution: String,
}, opts);

// Home page promotional banners managed by admins.
const bannerSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 80 }, subtitle: { type: String, trim: true, maxlength: 160 },
  image: { type: String, required: true }, link: { type: String, trim: true, maxlength: 300 },
  active: { type: Boolean, default: true }, order: { type: Number, default: 0 },
}, opts);

const reportSchema = new Schema({
  targetType: { type: String, enum: ['request', 'product', 'user', 'order'], required: true }, target: { type: Schema.Types.ObjectId, required: true },
  targetTitle: String, reporter: oid('User'), source: { type: String, enum: ['user', 'system'], default: 'user' },
  reason: { type: String, required: true, trim: true, maxlength: 200 }, details: { type: String, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['open', 'actioned', 'dismissed'], default: 'open', index: true }, note: String,
}, opts);

const payoutSchema = new Schema({
  seller: oid('User', { required: true, index: true }), amount: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['requested', 'paid', 'rejected'], default: 'requested', index: true }, note: String, paidAt: Date,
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
export const Review = m('Review', reviewSchema);
export const Conversation = m('Conversation', conversationSchema);
export const Message = m('Message', messageSchema);
export const Dispute = m('Dispute', disputeSchema);
export const Report = m('Report', reportSchema);
export const Banner = m('Banner', bannerSchema);
export const Payout = m('Payout', payoutSchema);

// Knowledge base for the assistant (RAG): FAQs and policies written by admins. Retrieved by text search.
const helpArticleSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  body: { type: String, required: true, trim: true, maxlength: 5000 },
  tags: [{ type: String, trim: true, maxlength: 40 }],
  kind: { type: String, enum: ['faq', 'policy'], default: 'faq' },
  active: { type: Boolean, default: true },
  embedding: { type: [Number], select: false },
}, opts);
helpArticleSchema.index({ title: 'text', body: 'text', tags: 'text' }, { weights: { title: 5, tags: 3, body: 1 } });
export const HelpArticle = m('HelpArticle', helpArticleSchema);

// Browser push subscriptions (Web Push / VAPID), one per device and browser.
const pushSubSchema = new Schema({
  user: oid('User', { required: true, index: true }),
  endpoint: { type: String, required: true, unique: true },
  keys: { p256dh: String, auth: String },
}, opts);
export const PushSubscription = m('PushSubscription', pushSubSchema);
