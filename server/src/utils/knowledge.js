import { HelpArticle } from '../models/index.js';
import { escapeRegex } from './helpers.js';
import { getSettings } from './settings.js';
import { indexDoc, semanticSearch } from './vector.js';

// Starter FAQs and policies. Admins edit them (Admin -> Help articles); these are only inserted into an empty collection.
async function defaults() {
  const s = await getSettings();
  return [
    { kind: 'faq', title: 'How does REQORA work?', tags: ['how', 'request', 'offer', 'kaise'], body: `Buyers post a request describing the product, quantity, budget and city. Sellers who can supply it send offers. The buyer compares offers and accepts one, then checks out and tracks the order. If no seller makes an offer within ${Number(s.escalationHours) || 48} hours, the request is escalated to suppliers who source it from wholesale markets. Buyers can also buy listed products directly from the marketplace.` },
    { kind: 'faq', title: 'How are offers ranked?', tags: ['compare', 'offers', 'ranking', 'recommended'], body: 'The "Recommended" order scores every offer: relevance to your request 25%, total price 30%, delivery time 20% and seller reliability 25%. The cheapest and fastest offers get full points for price and delivery. Open "Why this order?" on your request to see each offer\'s points.' },
    { kind: 'faq', title: 'What is the seller reliability indicator?', tags: ['reliability', 'trust', 'seller', 'rating'], body: 'Each seller gets a reliability score from 0 to 100 based on reviews (40%), completed versus cancelled orders (35%) and disputes (25%). Sellers with fewer than three finished orders and no reviews are shown as "New seller".' },
    { kind: 'faq', title: 'How do I post a good request?', tags: ['post', 'request', 'write', 'details'], body: 'Write what the product is, the brand if it matters, the specifications (for example RAM 16GB), the quantity, your budget and your delivery city. You can add a reference photo. You can write in English, Urdu or Roman Urdu, and use "Fill details with AI" to fill the form for you to check.' },
    { kind: 'faq', title: 'Saved request alerts', tags: ['alert', 'notify', 'saved'], body: 'Open your request and turn on "Alert me" to be notified when a matching product is listed. You can also save other buyers\' community requests to follow them. Alerts stop when the request is fulfilled or expires.' },
    { kind: 'policy', title: 'Payments', tags: ['payment', 'cod', 'cash', 'jazzcash', 'easypaisa', 'card'], body: `Cash on delivery is available on every order.${s.paymentMode === 'test' ? ' JazzCash, Easypaisa and card currently run in test mode only, so no real money moves.' : s.paymentMode === 'live' ? ' Card payments are live through Stripe\'s secure payment page; REQORA never sees your card number. JazzCash and Easypaisa are not available yet.' : ' Online payment methods are currently turned off.'} REQORA never asks for your password or card number in chat.` },
    { kind: 'policy', title: 'Returns and exchanges', tags: ['return', 'exchange', 'refund', 'wapas'], body: 'You can ask for a return or an exchange within 7 days of delivery from the order page. The seller approves or declines with a reason. For a return, you send the item back and the refund is recorded; for an exchange, the seller sends a replacement. If you disagree with the seller, open a dispute and an admin decides.' },
    { kind: 'policy', title: 'Cancelling an order', tags: ['cancel', 'order'], body: 'A buyer can cancel an order before it is shipped. After shipping, use a return or a dispute instead.' },
    { kind: 'policy', title: 'Delivery and tracking', tags: ['delivery', 'tracking', 'courier', 'city', 'zone'], body: 'Each seller sets the cities they deliver to and their usual delivery time; checkout tells you if a seller does not deliver to your city. The order page shows each stage (confirmed, packed, shipped, out for delivery, delivered) and the courier tracking link when the seller adds one. Delivery times are estimates, not guarantees.' },
    { kind: 'policy', title: 'Disputes', tags: ['dispute', 'problem', 'complaint'], body: 'If an order goes wrong and you cannot agree with the seller, open a dispute from the order page. Both sides add statements and photos, and an admin reviews and decides. Dispute outcomes affect the seller\'s reliability score.' },
    { kind: 'policy', title: 'Reviews', tags: ['review', 'rating'], body: 'Only buyers who completed an order can review it. Sellers can reply to reviews. Ratings count toward the seller reliability indicator.' },
  ];
}
export async function ensureHelpArticles() {
  if (await HelpArticle.estimatedDocumentCount()) return;
  const docs = await HelpArticle.insertMany(await defaults());
  docs.forEach((d) => indexDoc('help', d));
}

// Retrieval for the assistant: semantic search (AI service vectors) first, then full-text search, then keywords. Returns at most `limit` passages.
export async function searchHelp(query, limit = 3) {
  await ensureHelpArticles();
  const q = String(query || '').trim().slice(0, 200);
  if (!q) return [];
  let rows = (await semanticSearch('help', q, { filter: { active: true }, limit, minScore: 0.35 })) || [];
  if (!rows.length) rows = await HelpArticle.find({ active: true, $text: { $search: q } }, { score: { $meta: 'textScore' } }).sort({ score: { $meta: 'textScore' } }).limit(limit).lean().catch(() => []);
  if (!rows.length) {
    const terms = q.split(/\s+/).filter((t) => t.length > 2).slice(0, 6);
    if (terms.length) rows = await HelpArticle.find({ active: true, $or: terms.flatMap((t) => ['title', 'body', 'tags'].map((f) => ({ [f]: new RegExp(escapeRegex(t), 'i') }))) }).limit(limit).lean();
  }
  return rows.map((a) => ({ title: a.title, kind: a.kind, text: a.body }));
}
