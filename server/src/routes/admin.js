import { Router } from 'express';
import { User, Category, Product, BuyerRequest, Offer, Order, Setting, AuditLog } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { ApiError, wrap, required, paging, escapeRegex, notify, audit } from '../utils/helpers.js';
import { getSettings } from '../utils/settings.js';
import { pickImage, removeUpload } from '../middleware/upload.js';

const r = Router();
r.use(protect, allow('admin'));
const slug = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

r.get('/users', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query, 15);
  const f = {};
  if (req.query.role) f.role = req.query.role;
  if (req.query.status) f.status = req.query.status;
  if (req.query.q) { const rx = new RegExp(escapeRegex(req.query.q), 'i'); f.$or = [{ name: rx }, { email: rx }, { businessName: rx }]; }
  const [items, total] = await Promise.all([User.find(f).sort('-createdAt').skip(skip).limit(limit).lean(), User.countDocuments(f)]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

r.patch('/users/:id/status', wrap(async (req, res) => {
  if (!['active', 'suspended', 'pending'].includes(req.body.status)) throw new ApiError(400, 'Invalid status');
  const u = await User.findById(req.params.id);
  if (!u) throw new ApiError(404, 'User not found');
  if (u.role === 'admin') throw new ApiError(403, 'Admin accounts cannot be changed here');
  const before = u.status; u.status = req.body.status; await u.save();
  await audit(req.user._id, 'user.status', String(u._id), { before, after: u.status });
  await notify(u._id, 'account', `Your account status is now ${u.status}`, '/');
  res.json({ user: u });
}));

// Categories
r.get('/categories', wrap(async (_req, res) => res.json({ items: await Category.find().sort('name').lean() })));
r.post('/categories', wrap(async (req, res) => {
  required(req.body, ['name']);
  const c = await Category.create({ name: req.body.name, slug: slug(req.body.name), description: req.body.description });
  await audit(req.user._id, 'category.create', String(c._id));
  res.status(201).json({ category: c });
}));
r.patch('/categories/:id', wrap(async (req, res) => {
  const c = await Category.findById(req.params.id);
  if (!c) throw new ApiError(404, 'Category not found');
  if (req.body.name) { c.name = req.body.name; c.slug = slug(req.body.name); }
  if (req.body.description !== undefined) c.description = req.body.description;
  if (req.body.active !== undefined) c.active = !!req.body.active;
  await c.save();
  res.json({ category: c });
}));
r.delete('/categories/:id', wrap(async (req, res) => {
  if (await Product.exists({ category: req.params.id }) || await BuyerRequest.exists({ category: req.params.id })) throw new ApiError(409, 'Category is in use. Deactivate it instead.');
  await Category.deleteOne({ _id: req.params.id });
  res.json({ message: 'Category deleted' });
}));

// Products
r.get('/products', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query, 15);
  const f = {}; if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.name = new RegExp(escapeRegex(req.query.q), 'i');
  const [items, total] = await Promise.all([Product.find(f).populate('seller', 'businessName name').populate('category', 'name').sort('-createdAt').skip(skip).limit(limit).lean(), Product.countDocuments(f)]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));
r.patch('/products/:id/status', wrap(async (req, res) => {
  if (!['active', 'suspended'].includes(req.body.status)) throw new ApiError(400, 'Status must be active or suspended');
  const p = await Product.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
  if (!p) throw new ApiError(404, 'Product not found');
  await audit(req.user._id, 'product.status', String(p._id), { status: p.status });
  await notify(p.seller, 'product', `Your product "${p.name}" was ${p.status === 'active' ? 'reinstated' : 'suspended by an admin'}`, '/seller/products');
  res.json({ product: p });
}));

// Sets a product's picture from a pasted https image URL (e.g. a Cloudinary link).
r.patch('/products/:id/image', wrap(async (req, res) => {
  const image = pickImage(req);
  if (!image) throw new ApiError(400, 'Image URL is required');
  const p = await Product.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Product not found');
  const old = p.image; p.image = image; await p.save();
  if (old && old !== image) removeUpload(old).catch(() => {});
  await audit(req.user._id, 'product.image', String(p._id), { image });
  res.json({ product: p });
}));

// Requests / offers / orders (read-only monitoring + request cancel)
r.get('/requests', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query, 15);
  const f = {}; if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.title = new RegExp(escapeRegex(req.query.q), 'i');
  const [items, total] = await Promise.all([BuyerRequest.find(f).populate('buyer', 'name email').populate('category', 'name').sort('-createdAt').skip(skip).limit(limit).lean(), BuyerRequest.countDocuments(f)]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));
r.post('/requests/:id/cancel', wrap(async (req, res) => {
  const d = await BuyerRequest.findOneAndUpdate({ _id: req.params.id, status: { $nin: ['ordered', 'completed', 'cancelled'] } }, { status: 'cancelled', $push: { statusHistory: { status: 'cancelled', by: req.user._id, note: req.body.reason || 'Cancelled by admin' } } }, { new: true });
  if (!d) throw new ApiError(409, 'Request cannot be cancelled');
  await Offer.updateMany({ request: d._id, status: 'pending' }, { status: 'rejected' });
  await audit(req.user._id, 'request.cancel', String(d._id));
  await notify(d.buyer, 'request', `Your request "${d.title}" was cancelled by an administrator`, `/buyer/requests/${d._id}`);
  res.json({ request: d });
}));
r.get('/offers', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query, 15);
  const f = {}; if (req.query.status) f.status = req.query.status;
  const [items, total] = await Promise.all([Offer.find(f).populate('seller', 'businessName name').populate('request', 'title').sort('-createdAt').skip(skip).limit(limit).lean(), Offer.countDocuments(f)]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));
r.get('/orders', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query, 15);
  const f = {}; if (req.query.status) f.status = req.query.status;
  const [items, total] = await Promise.all([Order.find(f).populate('buyer', 'name').populate('seller', 'businessName name').sort('-createdAt').skip(skip).limit(limit).lean(), Order.countDocuments(f)]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

// Settings & audit
r.get('/settings', wrap(async (_req, res) => res.json({ settings: await getSettings() })));
r.put('/settings', wrap(async (req, res) => {
  const allowed = ['platformName', 'supportEmail', 'requireVerification', 'commissionRate'];
  for (const k of allowed) if (req.body[k] !== undefined) await Setting.updateOne({ key: k }, { value: req.body[k] }, { upsert: true });
  await audit(req.user._id, 'settings.update', 'settings', req.body);
  res.json({ settings: await getSettings() });
}));
r.get('/audit', wrap(async (_req, res) => res.json({ items: await AuditLog.find().sort('-createdAt').limit(50).populate('actor', 'name').lean() })));

export default r;
