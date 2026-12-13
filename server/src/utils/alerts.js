import { BuyerRequest, Category } from '../models/index.js';
import { notify } from './helpers.js';
import { words } from './extract.js';

// Saved request alerts: when a product becomes visible, tell buyers whose open request matches it
// (their own request with alerts on, or a community request they saved). Match = same category (or its parent)
// plus at least one shared keyword, or two shared keywords in any category.
export async function alertMatchingRequests(product) {
  if (!product || product.status !== 'active' || ['pending', 'rejected'].includes(product.approval)) return;
  const cat = await Category.findById(product.category).select('parent').lean();
  const cats = [product.category, cat?.parent].filter(Boolean).map(String);
  const have = words(`${product.name} ${product.brand || ''}`);
  const rows = await BuyerRequest.find({
    status: { $in: ['open', 'offers_received', 'supplier_sourcing', 'supplier_offers_received'] },
    $or: [{ alert: true }, { 'savedBy.0': { $exists: true } }],
  }).select('buyer title brand specs category alert savedBy matching').sort('-createdAt').limit(300).lean();
  const sends = [];
  for (const r of rows) {
    const want = r.matching?.keywords?.length ? r.matching.keywords : words(`${r.title} ${r.brand || ''}`);
    const shared = want.filter((w) => have.includes(w)).length;
    const sameCat = r.category && cats.includes(String(r.category));
    if (!((sameCat && shared >= 1) || shared >= 2)) continue;
    const msg = `A product matching "${r.title}" was just listed: ${product.name}`;
    if (r.alert) sends.push(notify(r.buyer, 'request_alert', msg, `/products/${product._id}`));
    for (const u of r.savedBy || []) if (String(u) !== String(r.buyer)) sends.push(notify(u, 'request_alert', msg, `/products/${product._id}`));
  }
  await Promise.all(sends);
}
