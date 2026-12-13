import { Product, User, BuyerRequest, Order, Offer } from '../models/index.js';
import { escapeRegex } from './helpers.js';
import { words } from './extract.js';
import { semanticSearch, nearest, vectorConfig } from './vector.js';

// Recommendations, alternative products and price suggestions. Each uses semantic vectors (AI service +
// Atlas Vector Search) when switched on, and falls back to keywords, categories and sales data otherwise.
const LIVE = { status: 'active', approval: { $nin: ['pending', 'rejected'] } };
async function liveFilter(extra = {}) {
  const suspended = await User.find({ role: 'seller', status: 'suspended' }).distinct('_id');
  return { ...LIVE, seller: { $nin: suspended }, ...extra };
}
// Re-loads products in the given order with what a product card needs.
async function cards(ids) {
  const rows = await Product.find({ _id: { $in: ids } }).populate('seller', 'businessName name').populate('category', 'name').lean();
  const by = new Map(rows.map((p) => [String(p._id), p]));
  return ids.map((id) => by.get(String(id))).filter(Boolean);
}
// Keyword fallback: products sharing the most words with the text (same category ranks higher).
async function keywordMatches(text, { filter, category, limit }) {
  const ws = words(text).slice(0, 8);
  if (!ws.length) return [];
  const rx = ws.map((w) => new RegExp(escapeRegex(w), 'i'));
  const rows = await Product.find({ ...filter, $or: ['name', 'brand', 'description'].flatMap((f) => rx.map((r) => ({ [f]: r }))) })
    .select('name brand description category price').limit(200).lean();
  const score = (p) => ws.filter((w) => `${p.name} ${p.brand || ''} ${p.description || ''}`.toLowerCase().includes(w)).length / ws.length
    + (category && String(p.category) === String(category) ? 0.3 : 0);
  return rows.map((p) => ({ ...p, _score: score(p) })).filter((p) => p._score >= 0.34).sort((a, b) => b._score - a._score).slice(0, limit);
}

// "You could buy this instead": products close to a search or a request.
export async function findAlternatives({ text, category, exclude = [], limit = 6 }) {
  const filter = await liveFilter({ stock: { $gt: 0 }, ...(exclude.length && { _id: { $nin: exclude } }) });
  const sem = await semanticSearch('product', text, { filter, limit });
  if (sem?.length) return { method: 'semantic', items: await cards(sem.map((p) => p._id)) };
  const kw = await keywordMatches(text, { filter, category, limit });
  return { method: 'keyword', items: await cards(kw.map((p) => p._id)) };
}

// Products for the home page: from the buyer's recent requests, orders and saved requests; otherwise popular ones.
export async function recommendations(user, limit = 8) {
  const filter = await liveFilter({ stock: { $gt: 0 } });
  if (user?.role === 'buyer') {
    const [reqs, orders] = await Promise.all([
      BuyerRequest.find({ $or: [{ buyer: user._id }, { savedBy: user._id }] }).sort('-createdAt').limit(8).select('+embedding title brand description category').lean(),
      Order.find({ buyer: user._id }).sort('-createdAt').limit(10).select('items.product').lean(),
    ]);
    const bought = orders.flatMap((o) => (o.items || []).map((i) => i.product)).filter(Boolean);
    const notBought = { ...filter, _id: { $nin: bought } };
    // Semantic: the average of the buyer's recent request vectors, matched against products.
    const vecs = reqs.map((r) => r.embedding).filter((v) => v?.length);
    if (vecs.length && await vectorConfig()) {
      const avg = vecs[0].map((_x, i) => vecs.reduce((s, v) => s + (v[i] || 0), 0) / vecs.length);
      const norm = Math.hypot(...avg) || 1;
      try {
        const near = await nearest('product', avg.map((x) => x / norm), { filter: notBought, limit, minScore: 0.25 });
        if (near.length >= 3) return { reason: 'Based on what you asked for recently', method: 'semantic', items: await cards(near.map((p) => p._id)) };
      } catch { /* fall back below */ }
    }
    const boughtCats = bought.length ? await Product.find({ _id: { $in: bought } }).distinct('category') : [];
    const cats = [...new Set([...reqs.map((r) => String(r.category)), ...boughtCats.map(String)])].filter((c) => c && c !== 'undefined');
    if (cats.length) {
      const rows = await Product.find({ ...notBought, category: { $in: cats } }).sort({ 'rating.count': -1, 'rating.avg': -1, createdAt: -1 }).limit(limit).select('_id').lean();
      if (rows.length >= 3) return { reason: 'From categories you shop in', method: 'category', items: await cards(rows.map((p) => p._id)) };
    }
  }
  // Popular: most ordered in the last 60 days, topped up with the best rated.
  const since = new Date(Date.now() - 60 * 86400000);
  const top = await Order.aggregate([{ $match: { kind: 'product', status: { $ne: 'cancelled' }, createdAt: { $gte: since } } }, { $unwind: '$items' }, { $group: { _id: '$items.product', n: { $sum: '$items.quantity' } } }, { $sort: { n: -1 } }, { $limit: limit * 2 }]);
  const live = new Set((await Product.find({ ...filter, _id: { $in: top.map((t) => t._id) } }).distinct('_id')).map(String));
  const ids = top.map((t) => String(t._id)).filter((id) => live.has(id)).slice(0, limit);
  if (ids.length < limit) {
    const more = await Product.find({ ...filter, _id: { $nin: ids } }).sort({ 'rating.avg': -1, 'rating.count': -1, createdAt: -1 }).limit(limit - ids.length).select('_id').lean();
    ids.push(...more.map((p) => String(p._id)));
  }
  return { reason: 'Popular on REQORA', method: 'popular', items: await cards(ids) };
}

const quantile = (sorted, q) => {
  const pos = (sorted.length - 1) * q; const lo = Math.floor(pos); const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};
const roundPrice = (n) => (n >= 1000 ? Math.round(n / 50) * 50 : Math.round(n / 10) * 10);

// Dynamic price suggestion for a seller: the price range of similar live listings and accepted offers,
// nudged up when buyer demand is higher than supply and down when it is lower. The seller decides.
export async function priceSuggestion({ name, category, condition, seller }) {
  const text = String(name || '').trim();
  if (text.length < 3) return { enough: false, message: 'Type the product name first.' };
  const filter = await liveFilter(condition ? { condition } : {});
  if (seller) filter.seller = { $nin: [...filter.seller.$nin, seller] }; // the seller's own listings are not the market
  let similar = await semanticSearch('product', text, { filter: { ...filter, ...(category && { category }) }, limit: 25, minScore: 0.45 });
  const method = similar?.length ? 'semantic' : 'keyword';
  if (!similar?.length) similar = await keywordMatches(text, { filter: { ...filter, ...(category && { category }) }, category, limit: 25 });
  const since = new Date(Date.now() - 180 * 86400000);
  const ws = words(text);
  const reqs = await BuyerRequest.find({ ...(category && { category }), createdAt: { $gte: since } }).select('title status createdAt').limit(500).lean();
  const related = reqs.filter((r) => { const rw = words(r.title); return rw.length && rw.filter((w) => ws.includes(w)).length / Math.min(rw.length, ws.length || 1) >= 0.5; });
  const offers = related.length ? await Offer.find({ request: { $in: related.map((r) => r._id) }, status: 'accepted' }).select('price').lean() : [];
  const prices = [...similar.map((p) => p.price), ...offers.map((o) => o.price)].filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (prices.length < 3) return { enough: false, count: prices.length, message: 'Not enough similar listings yet to suggest a price.' };
  // Demand vs supply over the last 30 days: open requests like this one vs similar live listings.
  const recent = related.filter((r) => new Date(r.createdAt) >= new Date(Date.now() - 30 * 86400000)).length;
  const ratio = recent / Math.max(1, similar.length);
  const demand = ratio >= 0.5 ? 'high' : ratio < 0.1 ? 'low' : 'normal';
  const q = demand === 'high' ? 0.6 : demand === 'low' ? 0.4 : 0.5;
  return {
    enough: true, method, count: prices.length, demand,
    min: prices[0], max: prices[prices.length - 1],
    low: roundPrice(quantile(prices, 0.25)), median: roundPrice(quantile(prices, 0.5)), high: roundPrice(quantile(prices, 0.75)),
    suggested: roundPrice(quantile(prices, q)),
    note: demand === 'high' ? `${recent} buyers asked for something similar in the last 30 days, more than there are listings, so a price a little above the middle should still sell.`
      : demand === 'low' ? 'Few buyers asked for this recently, so a price a little below the middle helps it sell.'
        : 'Demand and supply look balanced, so the middle of the range is a fair price.',
    examples: similar.slice(0, 4).map((p) => ({ name: p.name, price: p.price })),
  };
}
