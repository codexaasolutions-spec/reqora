import { Router } from 'express';
import fs from 'fs';
import { Category, Product, User, Offer } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { upload, imageUrl } from '../middleware/upload.js';
import { ApiError, wrap, required, num, pick, paging, escapeRegex } from '../utils/helpers.js';

const r = Router();

r.get('/categories', wrap(async (_req, res) => res.json({ items: await Category.find({ active: true }).sort('name').lean() })));

// Public catalog: only active products from non-suspended sellers.
r.get('/products', wrap(async (req, res) => {
  const { q, category, minPrice, maxPrice, sort, inStock } = req.query;
  const { page, limit, skip } = paging(req.query);
  const suspended = await User.find({ role: 'seller', status: 'suspended' }).distinct('_id');
  const filter = { status: 'active', seller: { $nin: suspended } };
  if (q) filter.$or = ['name', 'description', 'brand'].map((f) => ({ [f]: new RegExp(escapeRegex(q), 'i') }));
  if (category) filter.category = category;
  if (minPrice || maxPrice) filter.price = { ...(minPrice && { $gte: Number(minPrice) }), ...(maxPrice && { $lte: Number(maxPrice) }) };
  if (inStock === 'true') filter.stock = { $gt: 0 };
  const sorts = { price_asc: { price: 1 }, price_desc: { price: -1 }, newest: { createdAt: -1 } };
  const [items, total] = await Promise.all([
    Product.find(filter).populate('category', 'name').populate('seller', 'businessName name').sort(sorts[sort] || { createdAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

r.get('/products/mine', protect, allow('seller'), wrap(async (req, res) => {
  const items = await Product.find({ seller: req.user._id, status: { $ne: 'archived' } }).populate('category', 'name').sort('-createdAt').lean();
  res.json({ items });
}));

r.get('/products/:id', wrap(async (req, res) => {
  const p = await Product.findOne({ _id: req.params.id, status: 'active' }).populate('category', 'name').populate('seller', 'businessName name city').lean();
  if (!p) throw new ApiError(404, 'Product not found');
  const related = await Product.find({ category: p.category?._id, _id: { $ne: p._id }, status: 'active' }).limit(4).lean();
  res.json({ product: p, related });
}));

function productFields(body) {
  const f = pick(body, ['name', 'description', 'category', 'brand', 'price', 'stock', 'lowStockThreshold']);
  if (f.price !== undefined) f.price = num(f.price, 'Price');
  if (f.stock !== undefined) f.stock = num(f.stock, 'Stock', { integer: true });
  if (f.lowStockThreshold !== undefined) f.lowStockThreshold = num(f.lowStockThreshold, 'Low stock threshold', { integer: true });
  return f;
}

r.post('/products', protect, allow('seller'), upload.single('image'), wrap(async (req, res) => {
  required(req.body, ['name', 'category', 'price', 'stock']);
  if (!(await Category.exists({ _id: req.body.category, active: true }))) throw new ApiError(400, 'Choose a valid category');
  const p = await Product.create({ ...productFields(req.body), seller: req.user._id, image: imageUrl(req.file) });
  res.status(201).json({ product: p });
}));

async function ownProduct(req) {
  const p = await Product.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Product not found');
  if (String(p.seller) !== String(req.user._id)) throw new ApiError(403, 'This product belongs to another seller');
  return p;
}

r.put('/products/:id', protect, allow('seller'), upload.single('image'), wrap(async (req, res) => {
  const p = await ownProduct(req);
  Object.assign(p, productFields(req.body));
  if (req.body.status && ['active', 'archived'].includes(req.body.status) && p.status !== 'suspended') p.status = req.body.status;
  if (req.file) p.image = imageUrl(req.file);
  await p.save();
  res.json({ product: p });
}));

r.patch('/products/:id/stock', protect, allow('seller'), wrap(async (req, res) => {
  const p = await ownProduct(req);
  p.stock = num(req.body.stock, 'Stock', { integer: true });
  await p.save();
  res.json({ product: p });
}));

r.delete('/products/:id', protect, allow('seller'), wrap(async (req, res) => {
  const p = await ownProduct(req);
  if (await Offer.exists({ product: p._id })) { p.status = 'archived'; await p.save(); return res.json({ message: 'Product archived (it is referenced by offers)' }); }
  if (p.image) fs.unlink(`.${p.image}`.replace('./uploads', 'uploads'), () => {});
  await p.deleteOne();
  res.json({ message: 'Product deleted' });
}));

export default r;
