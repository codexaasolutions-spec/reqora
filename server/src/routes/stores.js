import { Router } from 'express';
import { User, Product, Review, Banner } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { upload, pickImage, removeUpload } from '../middleware/upload.js';
import { ApiError, wrap, audit } from '../utils/helpers.js';

// ================= Seller storefronts =================
export const stores = Router();
const LIVE = { status: 'active', approval: { $nin: ['pending', 'rejected'] } };
const publicStore = (u) => ({ _id: u._id, businessName: u.businessName || u.name, city: u.city, businessDescription: u.businessDescription, store: u.store || {}, createdAt: u.createdAt, verified: u.status === 'active' });

// Seller edits their own storefront: tagline and about text, then logo and banner one image at a time.
stores.patch('/me', protect, allow('seller'), wrap(async (req, res) => {
  if (req.body.tagline !== undefined) req.user.set('store.tagline', String(req.body.tagline).trim().slice(0, 140));
  if (req.body.businessDescription !== undefined) req.user.businessDescription = String(req.body.businessDescription).trim().slice(0, 1000);
  // Delivery zones: list of cities (empty = delivers everywhere) and the usual delivery time in days.
  if (req.body.deliveryCities !== undefined) {
    const list = (Array.isArray(req.body.deliveryCities) ? req.body.deliveryCities : String(req.body.deliveryCities).split(','))
      .map((c) => String(c).trim().slice(0, 60)).filter(Boolean);
    req.user.set('store.deliveryCities', [...new Map(list.map((c) => [c.toLowerCase(), c])).values()].slice(0, 60));
  }
  if (req.body.deliveryDays !== undefined) {
    const d = req.body.deliveryDays === '' || req.body.deliveryDays === null ? undefined : Number(req.body.deliveryDays);
    if (d !== undefined && (!Number.isInteger(d) || d < 0 || d > 60)) throw new ApiError(400, 'Delivery time must be 0-60 days');
    req.user.set('store.deliveryDays', d);
  }
  await req.user.save();
  res.json({ store: publicStore(req.user) });
}));
stores.post('/me/:slot', protect, allow('seller'), upload.single('image'), wrap(async (req, res) => {
  const { slot } = req.params;
  if (!['logo', 'banner'].includes(slot)) throw new ApiError(404, 'Unknown image');
  const url = req.body.remove === 'true' ? undefined : pickImage(req);
  if (!url && req.body.remove !== 'true') throw new ApiError(400, 'Choose an image');
  const old = req.user.store?.[slot];
  req.user.set(`store.${slot}`, url);
  await req.user.save();
  if (old && old !== url) removeUpload(old).catch(() => {});
  res.json({ store: publicStore(req.user) });
}));

stores.get('/:id', wrap(async (req, res) => {
  const u = await User.findOne({ _id: req.params.id, role: 'seller', status: { $ne: 'suspended' } }).lean();
  if (!u) throw new ApiError(404, 'Store not found');
  const [products, agg, reviews] = await Promise.all([
    Product.find({ ...LIVE, seller: u._id }).populate('category', 'name').sort('-createdAt').limit(60).lean(),
    Review.aggregate([{ $match: { seller: u._id } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
    Review.find({ seller: u._id }).populate('buyer', 'name').populate('product', 'name').sort('-createdAt').limit(6).lean(),
  ]);
  res.json({
    store: publicStore(u),
    rating: agg[0] ? { avg: Math.round(agg[0].avg * 10) / 10, count: agg[0].count } : { avg: 0, count: 0 },
    products: products.map((p) => ({ ...p, seller: { _id: u._id, businessName: u.businessName, name: u.name } })),
    reviews: reviews.map((x) => ({ ...x, buyer: { name: x.buyer?.name?.split(' ')[0] } })),
  });
}));

// ================= Home banners =================
export const banners = Router();
banners.get('/', wrap(async (_req, res) => {
  res.json({ items: await Banner.find({ active: true }).sort('order -createdAt').limit(6).lean() });
}));
banners.get('/all', protect, allow('admin'), wrap(async (_req, res) => {
  res.json({ items: await Banner.find().sort('order -createdAt').lean() });
}));
const bannerFields = (body) => {
  const f = {};
  for (const k of ['title', 'subtitle', 'link']) if (body[k] !== undefined) f[k] = String(body[k]).trim();
  if (f.link && !/^(\/[^\s]*|https:\/\/[^\s"'<>]+)$/.test(f.link)) throw new ApiError(400, 'Link must be a page on this site (starting with /) or an https:// address');
  if (body.active !== undefined) f.active = body.active === true || body.active === 'true';
  if (body.order !== undefined) { f.order = Number(body.order); if (!Number.isFinite(f.order)) throw new ApiError(400, 'Order must be a number'); }
  return f;
};
banners.post('/', protect, allow('admin'), upload.single('image'), wrap(async (req, res) => {
  const f = bannerFields(req.body); const image = pickImage(req);
  if (!f.title) throw new ApiError(400, 'Title is required');
  if (!image) throw new ApiError(400, 'Add a banner image');
  const b = await Banner.create({ ...f, image });
  await audit(req.user._id, 'banner.create', String(b._id), {});
  res.status(201).json({ banner: b });
}));
banners.put('/:id', protect, allow('admin'), upload.single('image'), wrap(async (req, res) => {
  const b = await Banner.findById(req.params.id);
  if (!b) throw new ApiError(404, 'Banner not found');
  Object.assign(b, bannerFields(req.body));
  const image = pickImage(req);
  if (image && image !== b.image) { removeUpload(b.image).catch(() => {}); b.image = image; }
  await b.save();
  await audit(req.user._id, 'banner.update', String(b._id), {});
  res.json({ banner: b });
}));
banners.delete('/:id', protect, allow('admin'), wrap(async (req, res) => {
  const b = await Banner.findByIdAndDelete(req.params.id);
  if (!b) throw new ApiError(404, 'Banner not found');
  removeUpload(b.image).catch(() => {});
  await audit(req.user._id, 'banner.delete', String(b._id), {});
  res.json({ ok: true });
}));
