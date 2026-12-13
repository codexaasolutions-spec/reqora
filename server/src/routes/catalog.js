import { Router } from 'express';
import { Category, Product, User, Offer, Review } from '../models/index.js';
import { getSettings } from '../utils/settings.js';
import { protect, allow, optionalAuth } from '../middleware/auth.js';
import { upload, pickImage, removeUpload, GALLERY_MAX } from '../middleware/upload.js';
import { ApiError, wrap, required, num, pick, paging, escapeRegex } from '../utils/helpers.js';
import { sellerReliability } from '../utils/reliability.js';
import { withPaths, categoryFilter } from '../utils/categories.js';
import { alertMatchingRequests } from '../utils/alerts.js';
import { indexDoc } from '../utils/vector.js';
import { findAlternatives, recommendations, priceSuggestion } from '../utils/recommend.js';

const r = Router();

r.get('/categories', wrap(async (_req, res) => res.json({ items: withPaths(await Category.find({ active: true }).lean()) })));

// Public catalog: only active products from non-suspended sellers.
r.get('/products', wrap(async (req, res) => {
  const { q, category, minPrice, maxPrice, sort, inStock, brand, minRating, condition } = req.query;
  const { page, limit, skip } = paging(req.query);
  const suspended = await User.find({ role: 'seller', status: 'suspended' }).distinct('_id');
  const filter = { status: 'active', seller: { $nin: suspended }, approval: { $nin: ['pending', 'rejected'] } };
  if (brand) filter.brand = new RegExp(`^${escapeRegex(brand)}$`, 'i');
  if (minRating) filter['rating.avg'] = { $gte: Number(minRating) };
  if (condition) filter.condition = condition;
  if (q) filter.$or = ['name', 'description', 'brand'].map((f) => ({ [f]: new RegExp(escapeRegex(q), 'i') }));
  if (category) filter.category = await categoryFilter(category);
  if (minPrice || maxPrice) filter.price = { ...(minPrice && { $gte: Number(minPrice) }), ...(maxPrice && { $lte: Number(maxPrice) }) };
  if (inStock === 'true') filter.stock = { $gt: 0 };
  const sorts = { price_asc: { price: 1 }, price_desc: { price: -1 }, newest: { createdAt: -1 }, rating: { 'rating.avg': -1, 'rating.count': -1 } };
  const [items, total] = await Promise.all([
    Product.find(filter).populate('category', 'name').populate('seller', 'businessName name').sort(sorts[sort] || { createdAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  // Nothing found for a search: suggest close alternatives (semantic when the AI service is on).
  const alternatives = !total && q && page === 1 ? await findAlternatives({ text: q, category: category || undefined, limit: 8 }) : undefined;
  res.json({ items, total, page, pages: Math.ceil(total / limit), ...(alternatives && { alternatives }) });
}));

// Home page "Recommended for you" (personal for signed-in buyers, popular otherwise).
r.get('/products/recommended', optionalAuth, wrap(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json(await recommendations(req.user, Math.min(12, Number(req.query.limit) || 8)));
}));

// Seller/supplier pricing help: market range for similar items, adjusted for current demand.
r.get('/products/price-suggestion', protect, allow('seller', 'supplier'), wrap(async (req, res) => {
  const { name, category, condition } = req.query;
  res.json(await priceSuggestion({ name: String(name || '').slice(0, 200), category: /^[a-f\d]{24}$/i.test(String(category || '')) ? category : undefined, condition: ['new', 'used', 'refurbished'].includes(condition) ? condition : undefined, seller: req.user._id }));
}));

// Brands that appear in the live catalogue (for the brand filter).
r.get('/products/brands', wrap(async (req, res) => {
  const f = { status: 'active', approval: { $nin: ['pending', 'rejected'] }, brand: { $nin: [null, ''] } };
  if (req.query.category) f.category = await categoryFilter(req.query.category);
  res.json({ items: (await Product.distinct('brand', f)).sort((a, b) => a.localeCompare(b)) });
}));

r.get('/products/mine', protect, allow('seller'), wrap(async (req, res) => {
  const items = await Product.find({ seller: req.user._id, status: { $ne: 'archived' } }).populate('category', 'name').sort('-createdAt').lean();
  res.json({ items });
}));

// Search-as-you-type: a few matching products, categories and brands.
const LIVE = { status: 'active', approval: { $nin: ['pending', 'rejected'] } };
r.get('/products/suggest', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q.length < 2) return res.json({ products: [], categories: [], brands: [] });
  const rx = new RegExp(escapeRegex(q), 'i');
  const [products, categories, brands] = await Promise.all([
    Product.find({ ...LIVE, name: rx }).select('name image price').sort('-rating.count -createdAt').limit(6).lean(),
    Category.find({ active: true, name: rx }).select('name').limit(3).lean(),
    Product.distinct('brand', { ...LIVE, brand: rx }),
  ]);
  res.json({ products, categories, brands: brands.filter(Boolean).slice(0, 3) });
}));

// Photo search runs in the browser: it needs each live product's photo to compare against.
r.get('/products/visual', wrap(async (_req, res) => {
  const items = await Product.find({ ...LIVE, image: { $nin: [null, ''] } }).select('name image price brand').sort('-createdAt').limit(400).lean();
  res.json({ items });
}));

r.get('/products/:id', wrap(async (req, res) => {
  const p = await Product.findOne({ _id: req.params.id, status: 'active', approval: { $nin: ['pending', 'rejected'] } }).populate('category', 'name').populate('seller', 'businessName name city createdAt status store.deliveryCities store.deliveryDays').lean();
  if (!p || p.seller?.status === 'suspended') throw new ApiError(404, 'Product not found');
  const [related, reviews, dist, sellerAgg] = await Promise.all([
    Product.find({ category: p.category?._id, _id: { $ne: p._id }, status: 'active', approval: { $nin: ['pending', 'rejected'] } }).limit(4).lean(),
    Review.find({ product: p._id }).populate('buyer', 'name').sort('-createdAt').limit(30).lean(),
    Review.aggregate([{ $match: { product: p._id } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]),
    Review.aggregate([{ $match: { seller: p.seller._id } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
  ]);
  const distribution = [5, 4, 3, 2, 1].map((star) => ({ star, count: dist.find((d) => d._id === star)?.n || 0 }));
  const sellerRating = sellerAgg[0] ? { avg: Math.round(sellerAgg[0].avg * 10) / 10, count: sellerAgg[0].count } : { avg: 0, count: 0 };
  // Only the reviewer's first name is shown publicly.
  const sellerReliabilityInfo = (await sellerReliability([p.seller._id]))[String(p.seller._id)];
  res.json({ sellerReliability: sellerReliabilityInfo, product: p, related, reviews: reviews.map((x) => ({ ...x, buyer: { name: x.buyer?.name?.split(' ')[0] } })), distribution, sellerRating });
}));

function productFields(body) {
  const f = pick(body, ['name', 'description', 'category', 'brand', 'price', 'stock', 'lowStockThreshold', 'sku', 'condition']);
  if (f.condition && !['new', 'used', 'refurbished'].includes(f.condition)) throw new ApiError(400, 'Invalid condition');
  if (f.price !== undefined) f.price = num(f.price, 'Price');
  if (f.stock !== undefined) f.stock = num(f.stock, 'Stock', { integer: true });
  if (f.lowStockThreshold !== undefined) f.lowStockThreshold = num(f.lowStockThreshold, 'Low stock threshold', { integer: true });
  if (body.returnPolicy !== undefined) f.returnPolicy = String(body.returnPolicy).trim().slice(0, 600);
  // Variants and specifications arrive as JSON strings because the form is multipart.
  const list = (key) => {
    if (body[key] === undefined) return undefined;
    try { const v = JSON.parse(body[key]); if (!Array.isArray(v)) throw new Error(); return v; } catch { throw new ApiError(400, `Invalid ${key}`); }
  };
  const variants = list('variants');
  if (variants) {
    f.variants = variants.map((v) => ({ name: String(v?.name || '').trim().slice(0, 40), options: [...new Set((Array.isArray(v?.options) ? v.options : []).map((o) => String(o).trim().slice(0, 40)).filter(Boolean))].slice(0, 20) }))
      .filter((v) => v.name && v.options.length).slice(0, 3);
    if (new Set(f.variants.map((v) => v.name.toLowerCase())).size !== f.variants.length) throw new ApiError(400, 'Each option group needs a different name');
  }
  const specs = list('specs');
  if (specs) f.specs = specs.map((s) => ({ label: String(s?.label || '').trim().slice(0, 60), value: String(s?.value || '').trim().slice(0, 200) })).filter((s) => s.label && s.value).slice(0, 30);
  return f;
}

r.post('/products', protect, allow('seller'), upload.product(), wrap(async (req, res) => {
  required(req.body, ['name', 'category', 'price', 'stock']);
  if (!(await Category.exists({ _id: req.body.category, active: true }))) throw new ApiError(400, 'Choose a valid category');
  const { requireProductApproval } = await getSettings();
  const p = await Product.create({ ...productFields(req.body), seller: req.user._id, image: pickImage(req), gallery: (req.galleryUrls || []).slice(0, GALLERY_MAX), approval: requireProductApproval ? 'pending' : 'approved' });
  alertMatchingRequests(p).catch(() => {});
  indexDoc('product', p);
  res.status(201).json({ product: p });
}));

async function ownProduct(req) {
  const p = await Product.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Product not found');
  if (String(p.seller) !== String(req.user._id)) throw new ApiError(403, 'This product belongs to another seller');
  return p;
}

r.put('/products/:id', protect, allow('seller'), upload.product(), wrap(async (req, res) => {
  const p = await ownProduct(req);
  Object.assign(p, productFields(req.body));
  if (req.body.status && ['active', 'archived'].includes(req.body.status) && p.status !== 'suspended') p.status = req.body.status;
  const image = pickImage(req);
  if (image) p.image = image;
  // Gallery: keep the photos the seller left in place (keepGallery = JSON list of URLs), then add new uploads.
  if (req.body.keepGallery !== undefined || req.galleryUrls?.length) {
    let keep = p.gallery || [];
    if (req.body.keepGallery !== undefined) {
      let wanted = [];
      try { wanted = JSON.parse(req.body.keepGallery); } catch { throw new ApiError(400, 'Invalid gallery list'); }
      const removed = keep.filter((u) => !wanted.includes(u));
      keep = keep.filter((u) => wanted.includes(u));
      removed.forEach((u) => removeUpload(u).catch(() => {}));
    }
    const next = [...keep, ...(req.galleryUrls || [])];
    if (next.length > GALLERY_MAX) throw new ApiError(400, `A product can have up to ${GALLERY_MAX} extra photos`);
    p.gallery = next;
  }
  // A rejected listing goes back to the review queue once the seller edits it.
  if (p.approval === 'rejected') { p.approval = 'pending'; p.rejectionReason = undefined; }
  await p.save();
  indexDoc('product', p);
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
  if (p.image) removeUpload(p.image);
  (p.gallery || []).forEach((u) => removeUpload(u).catch(() => {}));
  await p.deleteOne();
  res.json({ message: 'Product deleted' });
}));

export default r;
