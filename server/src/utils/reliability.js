import { Order, Dispute, Review } from '../models/index.js';
import { words } from './extract.js';

// Seller reliability indicator (0-100), from platform data only:
//   rating 40 (average review; unrated = 3/5), completion 35 (delivered or completed vs cancelled orders),
//   disputes 25 (fewer disputes per order is better; a dispute lost to the buyer counts double).
// Sellers with fewer than 3 finished orders and no reviews are shown as "New seller" with no score.
export const RELIABILITY_FACTORS = 'Reviews 40% · completed vs cancelled orders 35% · disputes 25%';
export function reliabilityScore({ completed = 0, cancelled = 0, orders = 0, disputes = 0, lost = 0, rating = { avg: 0, count: 0 } }) {
  const finished = completed + cancelled;
  if (finished < 3 && !rating.count) return { score: null, level: 'new' };
  const ratingPart = (rating.count ? rating.avg : 3) / 5;
  const completion = finished ? completed / finished : 0.7;
  const disputePart = Math.max(0, 1 - ((disputes + lost) / Math.max(1, orders)) * 5);
  const score = Math.round(40 * ratingPart + 35 * completion + 25 * disputePart);
  return { score, level: score >= 85 ? 'excellent' : score >= 70 ? 'good' : score >= 50 ? 'fair' : 'low' };
}

export async function sellerReliability(ids) {
  if (!ids.length) return {};
  const [orders, disputes, reviews] = await Promise.all([
    Order.aggregate([{ $match: { seller: { $in: ids } } }, { $group: { _id: '$seller', orders: { $sum: 1 },
      completed: { $sum: { $cond: [{ $in: ['$status', ['delivered', 'completed']] }, 1, 0] } },
      cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } } } }]),
    Dispute.aggregate([{ $match: { seller: { $in: ids } } }, { $group: { _id: '$seller', disputes: { $sum: 1 }, lost: { $sum: { $cond: [{ $eq: ['$status', 'resolved_buyer'] }, 1, 0] } } } }]),
    Review.aggregate([{ $match: { seller: { $in: ids } } }, { $group: { _id: '$seller', avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
  ]);
  const by = (rows, id) => rows.find((x) => String(x._id) === String(id)) || {};
  return Object.fromEntries(ids.map((id) => {
    const o = by(orders, id); const d = by(disputes, id); const r = by(reviews, id);
    const stats = { orders: o.orders || 0, completed: o.completed || 0, cancelled: o.cancelled || 0, disputes: d.disputes || 0, lost: d.lost || 0, rating: { avg: r.count ? Math.round(r.avg * 10) / 10 : 0, count: r.count || 0 } };
    return [String(id), { ...stats, ...reliabilityScore(stats), factors: RELIABILITY_FACTORS }];
  }));
}

// How well an offer fits the request (0-1) with the reasons: product match 50%, brand 20%, condition 15%, quantity 15%.
export function offerRelevance(request, offer) {
  const want = words(`${request.title} ${request.brand || ''}`);
  const have = words(`${offer.product?.name || ''} ${offer.product?.brand || ''} ${offer.description || ''}`);
  const overlap = want.length ? want.filter((w) => have.includes(w)).length / want.length : 0;
  const reasons = []; let score = 0.5 * overlap;
  if (overlap >= 0.5) reasons.push('Matches what you asked for');
  if (request.brand) {
    const b = request.brand.toLowerCase().trim();
    if (String(offer.product?.brand || '').toLowerCase().trim() === b || String(offer.description || '').toLowerCase().includes(b)) { score += 0.2; reasons.push(`Brand ${request.brand}`); }
  } else score += 0.2;
  if (!request.condition || request.condition === 'any' || offer.product?.condition === request.condition) { score += 0.15; if (request.condition && request.condition !== 'any') reasons.push(`Condition: ${request.condition}`); }
  if (offer.quantity >= request.quantity) { score += 0.15; reasons.push('Full quantity'); }
  return { relevance: Math.round(score * 100) / 100, relevanceReasons: reasons };
}
