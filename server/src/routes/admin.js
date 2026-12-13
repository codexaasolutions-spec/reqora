import { Router } from 'express';
import { User, Category, Product, BuyerRequest, Offer, Order, Setting, AuditLog, Dispute, Report, Payout, SourcingOffer } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { ApiError, wrap, required, paging, escapeRegex, notify, audit } from '../utils/helpers.js';
import { getSettings, SETTING_KEYS, SOCIAL_KEYS } from '../utils/settings.js';
import { pickImage, removeUpload } from '../middleware/upload.js';
import { getStoredAI, publicView, validateAIInput, saveAI, configFromStored } from '../utils/ai-settings.js';
import { withPaths } from '../utils/categories.js';
import { alertMatchingRequests } from '../utils/alerts.js';
import { getStoredEmail, publicEmailView, validateEmailInput, saveEmail, testEmail } from '../utils/email.js';
import { HelpArticle } from '../models/index.js';
import { ensureHelpArticles } from '../utils/knowledge.js';
import { getAIConfig } from '../config/ai.js';
import { getStoredPayment, publicPaymentView, validatePaymentInput, savePayment, testStripeKey } from '../utils/payments.js';
import { decrypt } from '../utils/ai-settings.js';
import { getStoredPush, publicPushView, savePush } from '../utils/push.js';
import { getStoredSms, publicSmsView, validateSmsInput, saveSms, testSms, normalisePhone } from '../utils/sms.js';
import { getStoredVector, publicVectorView, validateVectorInput, saveVector, testVector, reindexAll, reindexStatus, vectorConfig, indexDoc } from '../utils/vector.js';
import { platformDemand } from './misc.js';
import { completeChat, withAITimeout, listModels } from '../utils/ai-provider.js';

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
r.get('/categories', wrap(async (_req, res) => res.json({ items: withPaths(await Category.find().lean()) })));
// Subcategories are one level deep: a parent must be a top-level category.
async function checkParent(parent, selfId) {
  if (!parent) return undefined;
  const p = await Category.findById(parent).lean();
  if (!p) throw new ApiError(400, 'Parent category not found');
  if (p.parent) throw new ApiError(400, 'Choose a top-level category as the parent');
  if (selfId && String(p._id) === String(selfId)) throw new ApiError(400, 'A category cannot be its own parent');
  if (selfId && await Category.exists({ parent: selfId })) throw new ApiError(400, 'This category has subcategories, so it must stay top-level');
  return p._id;
}
r.post('/categories', wrap(async (req, res) => {
  required(req.body, ['name']);
  const c = await Category.create({ name: req.body.name, slug: slug(req.body.name), description: req.body.description, parent: await checkParent(req.body.parent) });
  await audit(req.user._id, 'category.create', String(c._id));
  res.status(201).json({ category: c });
}));
r.patch('/categories/:id', wrap(async (req, res) => {
  const c = await Category.findById(req.params.id);
  if (!c) throw new ApiError(404, 'Category not found');
  if (req.body.name) { c.name = req.body.name; c.slug = slug(req.body.name); }
  if (req.body.description !== undefined) c.description = req.body.description;
  if (req.body.active !== undefined) c.active = !!req.body.active;
  if (req.body.parent !== undefined) c.parent = req.body.parent ? await checkParent(req.body.parent, c._id) : undefined;
  await c.save();
  res.json({ category: c });
}));
r.delete('/categories/:id', wrap(async (req, res) => {
  if (await Product.exists({ category: req.params.id }) || await BuyerRequest.exists({ category: req.params.id })) throw new ApiError(409, 'Category is in use. Deactivate it instead.');
  if (await Category.exists({ parent: req.params.id })) throw new ApiError(409, 'Delete or move its subcategories first.');
  await Category.deleteOne({ _id: req.params.id });
  res.json({ message: 'Category deleted' });
}));

// Products
r.get('/products', wrap(async (req, res) => {
  const { page, limit, skip } = paging(req.query, 15);
  const f = {}; if (req.query.status) f.status = req.query.status;
  if (req.query.approval === 'approved') f.approval = { $nin: ['pending', 'rejected'] }; else if (req.query.approval) f.approval = req.query.approval;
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

// Listing approvals: approve, or reject with a reason the seller sees.
r.patch('/products/:id/approval', wrap(async (req, res) => {
  const { approval, reason } = req.body;
  if (!['approved', 'rejected'].includes(approval)) throw new ApiError(400, 'Approval must be approved or rejected');
  if (approval === 'rejected' && !String(reason || '').trim()) throw new ApiError(400, 'Give a reason for the rejection');
  const before = await Product.findById(req.params.id).select('approval').lean();
  const p = await Product.findByIdAndUpdate(req.params.id, { approval, rejectionReason: approval === 'rejected' ? reason : undefined }, { new: true });
  if (p && approval === 'approved' && before?.approval !== 'approved') alertMatchingRequests(p).catch(() => {});
  if (!p) throw new ApiError(404, 'Product not found');
  await audit(req.user._id, 'product.approval', String(p._id), { approval, reason });
  await notify(p.seller, 'product', approval === 'approved' ? `"${p.name}" was approved and is now live` : `"${p.name}" was rejected: ${reason}`, '/seller/products');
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

// Disputes
r.get('/disputes', wrap(async (req, res) => {
  const f = {}; if (req.query.status) f.status = req.query.status;
  const items = await Dispute.find(f).populate('order', 'orderNumber total status item.title paymentStatus').populate('buyer', 'name email').populate('seller', 'businessName name email').populate('entries.by', 'name businessName').sort('-createdAt').limit(100).lean();
  res.json({ items });
}));
r.patch('/disputes/:id', wrap(async (req, res) => {
  const { status, resolution } = req.body;
  if (!['under_review', 'resolved_buyer', 'resolved_seller', 'closed'].includes(status)) throw new ApiError(400, 'Invalid dispute status');
  if (status !== 'under_review' && !String(resolution || '').trim()) throw new ApiError(400, 'Write the resolution so both parties understand the decision');
  const d = await Dispute.findById(req.params.id).populate('order');
  if (!d) throw new ApiError(404, 'Dispute not found');
  d.status = status; if (resolution) d.resolution = resolution;
  d.entries.push({ by: req.user._id, role: 'admin', text: resolution ? `Decision: ${resolution}` : 'Case is under review' });
  await d.save();
  // Deciding for the buyer records a refund on the order; the money itself moves outside the platform.
  if (status === 'resolved_buyer' && d.order) await Order.updateOne({ _id: d.order._id }, { paymentStatus: 'refunded' });
  await audit(req.user._id, 'dispute.update', String(d._id), { status, resolution });
  const msg = `Dispute on order ${d.order?.orderNumber}: ${status.replace(/_/g, ' ')}`;
  await notify(d.buyer, 'dispute', msg, `/buyer/orders/${d.order?._id}`);
  await notify(d.seller, 'dispute', msg, null);
  res.json({ dispute: d });
}));

// Flags: user reports and system-generated flags. A flag is not a confirmed violation until an admin acts on it.
r.get('/reports', wrap(async (req, res) => {
  const f = {}; if (req.query.status) f.status = req.query.status; if (req.query.source) f.source = req.query.source;
  const items = await Report.find(f).populate('reporter', 'name role').sort('-createdAt').limit(200).lean();
  res.json({ items });
}));
r.patch('/reports/:id', wrap(async (req, res) => {
  const { status, note, enforce } = req.body;
  if (!['actioned', 'dismissed', 'open'].includes(status)) throw new ApiError(400, 'Invalid status');
  const rep = await Report.findById(req.params.id);
  if (!rep) throw new ApiError(404, 'Report not found');
  if (enforce && status === 'actioned') {
    if (rep.targetType === 'product') await Product.updateOne({ _id: rep.target }, { status: 'suspended' });
    if (rep.targetType === 'user') await User.updateOne({ _id: rep.target, role: { $ne: 'admin' } }, { status: 'suspended' });
    if (rep.targetType === 'request') {
      const d = await BuyerRequest.findOneAndUpdate({ _id: rep.target, status: { $nin: ['ordered', 'completed', 'cancelled'] } }, { status: 'cancelled', $push: { statusHistory: { status: 'cancelled', by: req.user._id, note: 'Removed by an administrator after a report' } } });
      if (d) { await Offer.updateMany({ request: d._id, status: 'pending' }, { status: 'rejected' }); await SourcingOffer.updateMany({ request: d._id, status: 'pending' }, { status: 'rejected' }); }
    }
  }
  rep.status = status; rep.note = note; await rep.save();
  await audit(req.user._id, 'report.update', String(rep._id), { status, enforce: !!enforce });
  res.json({ report: rep });
}));

// Community request moderation: open reports grouped by the reported request, with the request itself.
r.get('/moderation/requests', wrap(async (req, res) => {
  const status = req.query.status === 'closed' ? { $in: ['actioned', 'dismissed'] } : 'open';
  const reps = await Report.find({ targetType: 'request', status }).populate('reporter', 'name role').sort('-createdAt').limit(300).lean();
  const ids = [...new Set(reps.map((x) => String(x.target)))];
  const reqs = await BuyerRequest.find({ _id: { $in: ids } }).populate('buyer', 'name email status').populate('category', 'name').lean();
  const items = reqs.map((rq) => ({ request: rq, reports: reps.filter((x) => String(x.target) === String(rq._id)) }))
    .sort((a, b) => b.reports.length - a.reports.length);
  res.json({ items });
}));
r.post('/moderation/requests/:id', wrap(async (req, res) => {
  const { action } = req.body; const note = String(req.body.note || '').trim().slice(0, 500);
  if (!['dismiss', 'remove', 'remove_suspend'].includes(action)) throw new ApiError(400, 'Invalid action');
  const rq = await BuyerRequest.findById(req.params.id);
  if (!rq) throw new ApiError(404, 'Request not found');
  if (action !== 'dismiss') {
    if (!note) throw new ApiError(400, 'Give a reason; the buyer is told why');
    const d = await BuyerRequest.findOneAndUpdate({ _id: rq._id, status: { $nin: ['ordered', 'completed', 'cancelled'] } }, { status: 'cancelled', $push: { statusHistory: { status: 'cancelled', by: req.user._id, note: `Removed by an administrator: ${note}` } } });
    if (d) { await Offer.updateMany({ request: d._id, status: 'pending' }, { status: 'rejected' }); await SourcingOffer.updateMany({ request: d._id, status: 'pending' }, { status: 'rejected' }); }
    await notify(rq.buyer, 'system', `Your request "${rq.title}" was removed by an administrator: ${note}`, `/buyer/requests/${rq._id}`);
    if (action === 'remove_suspend') await User.updateOne({ _id: rq.buyer, role: { $ne: 'admin' } }, { status: 'suspended' });
  }
  await Report.updateMany({ targetType: 'request', target: rq._id, status: 'open' }, { status: action === 'dismiss' ? 'dismissed' : 'actioned', note: note || undefined });
  await audit(req.user._id, `moderation.request.${action}`, String(rq._id), { note });
  res.json({ ok: true });
}));

// Payout requests from sellers and suppliers
r.get('/payouts', wrap(async (req, res) => {
  const f = {}; if (req.query.status) f.status = req.query.status;
  res.json({ items: await Payout.find(f).populate('seller', 'businessName name email role').sort('-createdAt').limit(200).lean() });
}));
r.patch('/payouts/:id', wrap(async (req, res) => {
  if (!['paid', 'rejected'].includes(req.body.status)) throw new ApiError(400, 'Status must be paid or rejected');
  const p = await Payout.findOneAndUpdate({ _id: req.params.id, status: 'requested' }, { status: req.body.status, note: req.body.note, ...(req.body.status === 'paid' && { paidAt: new Date() }) }, { new: true });
  if (!p) throw new ApiError(409, 'This payout was already processed');
  await audit(req.user._id, 'payout.update', String(p._id), { status: p.status });
  await notify(p.seller, 'payout', `Your payout of Rs ${p.amount.toLocaleString('en-PK')} was ${p.status === 'paid' ? 'paid' : 'rejected'}`, null);
  res.json({ payout: p });
}));

// Settings & audit
r.get('/settings', wrap(async (_req, res) => res.json({ settings: await getSettings() })));
r.put('/settings', wrap(async (req, res) => {
  const allowed = SETTING_KEYS;
  const nums = { commissionRate: [0, 100], requestValidityDays: [1, 365], escalationHours: [1, 720], deliveryFee: [0, 100000] };
  if (req.body.paymentMode !== undefined && !['off', 'test', 'live'].includes(req.body.paymentMode)) throw new ApiError(400, 'Invalid payment mode');
  for (const [k, [lo, hi]] of Object.entries(nums)) if (req.body[k] !== undefined) { const n = Number(req.body[k]); if (!Number.isFinite(n) || n < lo || n > hi) throw new ApiError(400, `${k} must be between ${lo} and ${hi}`); req.body[k] = n; }
  for (const k of ['supportPhone', 'officeAddress']) if (req.body[k] !== undefined) {
    req.body[k] = String(req.body[k] || '').trim();
    if (req.body[k].length > (k === 'supportPhone' ? 40 : 200)) throw new ApiError(400, `${k} is too long`);
  }
  if (req.body.socialLinks !== undefined) {
    // Only known networks; each link is empty (hidden in the footer) or an http(s) address.
    const links = {};
    for (const n of SOCIAL_KEYS) {
      const v = String(req.body.socialLinks?.[n] || '').trim();
      if (v && (!/^https?:\/\/\S+$/i.test(v) || v.length > 300)) throw new ApiError(400, `Enter a full web address for ${n} (starting with https://)`);
      links[n] = v;
    }
    req.body.socialLinks = links;
  }
  for (const k of allowed) if (req.body[k] !== undefined) await Setting.updateOne({ key: k }, { value: req.body[k] }, { upsert: true });
  await audit(req.user._id, 'settings.update', 'settings', req.body);
  res.json({ settings: await getSettings() });
}));
// AI settings (provider, model, key). The key is write-only: it is encrypted in Mongo and only its last 4 characters are shown.
const envAIInUse = () => !!getAIConfig();
r.get('/ai', wrap(async (_req, res) => {
  const stored = await getStoredAI();
  res.json({ ai: publicView(stored), source: stored?.provider ? 'admin' : envAIInUse() ? 'env' : 'none' });
}));
r.put('/ai', wrap(async (req, res) => {
  const previous = await getStoredAI();
  const { value, error } = validateAIInput(req.body, previous);
  if (error) throw new ApiError(400, error);
  if (value.provider && !value.model) throw new ApiError(400, 'Enter the model name');
  if (value.provider === 'custom' && !value.baseUrl) throw new ApiError(400, 'A custom provider needs a base URL');
  await saveAI(value);
  // Never write the key into the audit log.
  await audit(req.user._id, 'ai.settings.update', 'ai', { provider: value.provider, model: value.model, enabled: value.enabled, keyChanged: !!req.body.apiKey || !!req.body.clearKey });
  res.json({ ai: publicView(value), source: value.provider ? 'admin' : envAIInUse() ? 'env' : 'none' });
}));
// Sends one tiny message with the form's values (unsaved ones included; a blank key keeps the saved one).
r.post('/ai/test', wrap(async (req, res) => {
  const { value, error } = validateAIInput(req.body, await getStoredAI());
  if (error) throw new ApiError(400, error);
  const config = configFromStored({ ...value, enabled: true });
  if (!config) return res.json({ ok: false, message: 'Incomplete: choose a provider, enter the model name and an API key (local providers need no key).' });
  const started = Date.now(); let failure = 'No reply';
  const text = await withAITimeout(async (signal) => {
    try { return await completeChat(config, 'Reply with the single word OK.', [{ role: 'user', content: 'Say OK' }], signal); } catch (e) { failure = String(e?.message || 'Request failed').slice(0, 120); throw e; }
  }, config.timeout);
  if (!text) return res.json({ ok: false, message: failure === 'No reply' ? `No reply within ${config.timeout / 1000}s` : `${failure}. Check the key, the model name and the base URL.` });
  res.json({ ok: true, message: `Connected in ${((Date.now() - started) / 1000).toFixed(1)}s. Reply: "${text.trim().slice(0, 60)}"` });
}));
// Live model list from the provider (uses the form's key/URL, or the saved key when the key field is blank).
r.post('/ai/models', wrap(async (req, res) => {
  const { value, error } = validateAIInput({ ...req.body, model: req.body?.model || 'list' }, await getStoredAI());
  if (error) throw new ApiError(400, error);
  const config = configFromStored({ ...value, enabled: true });
  if (!config) return res.json({ ok: false, models: [], message: 'Choose a provider and enter its API key first.' });
  try {
    const models = await listModels(config);
    res.json({ ok: true, models, message: `${models.length} models found` });
  } catch (e) {
    res.json({ ok: false, models: [], message: `${String(e?.message || 'Could not load models').slice(0, 120)}. Check the key and base URL, or type the model name.` });
  }
}));
// Email (SMTP) settings for email notifications. The password is write-only and stored encrypted.
r.get('/email', wrap(async (_req, res) => res.json({ email: publicEmailView(await getStoredEmail()) })));
r.put('/email', wrap(async (req, res) => {
  const { value, error } = validateEmailInput(req.body, await getStoredEmail());
  if (error) throw new ApiError(400, error);
  await saveEmail(value);
  await audit(req.user._id, 'email.settings.update', 'email', { enabled: value.enabled, host: value.host });
  res.json({ email: publicEmailView(value) });
}));
r.post('/email/test', wrap(async (req, res) => {
  const { value, error } = validateEmailInput({ ...req.body, enabled: true }, await getStoredEmail());
  if (error) throw new ApiError(400, error);
  try { await testEmail(value, req.user.email); res.json({ ok: true, message: `Test email sent to ${req.user.email}` }); }
  catch (e) { res.json({ ok: false, message: `${String(e?.message || 'Could not send').slice(0, 160)}` }); }
}));

// Knowledge base (FAQs and policies) the assistant retrieves from.
r.get('/help-articles', wrap(async (_req, res) => { await ensureHelpArticles(); res.json({ items: await HelpArticle.find().sort('kind title').lean() }); }));
const articleFields = (b) => ({ title: String(b.title || '').trim(), body: String(b.body || '').trim(), kind: b.kind === 'policy' ? 'policy' : 'faq', active: b.active !== false, tags: (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(',')).map((t) => String(t).trim()).filter(Boolean).slice(0, 10) });
r.post('/help-articles', wrap(async (req, res) => {
  required(req.body, ['title', 'body']);
  const a = await HelpArticle.create(articleFields(req.body));
  indexDoc('help', a);
  await audit(req.user._id, 'help.create', String(a._id));
  res.status(201).json({ article: a });
}));
r.put('/help-articles/:id', wrap(async (req, res) => {
  required(req.body, ['title', 'body']);
  const a = await HelpArticle.findByIdAndUpdate(req.params.id, articleFields(req.body), { new: true, runValidators: true });
  if (!a) throw new ApiError(404, 'Article not found');
  indexDoc('help', a);
  res.json({ article: a });
}));
r.delete('/help-articles/:id', wrap(async (req, res) => { await HelpArticle.deleteOne({ _id: req.params.id }); res.json({ message: 'Deleted' }); }));
// Online payments (Stripe card payments). Keys are write-only and stored encrypted.
r.get('/payments', wrap(async (_req, res) => res.json({ payments: publicPaymentView(await getStoredPayment()) })));
r.put('/payments', wrap(async (req, res) => {
  const { value, error } = validatePaymentInput(req.body, await getStoredPayment());
  if (error) throw new ApiError(400, error);
  await savePayment(value);
  await audit(req.user._id, 'payments.settings.update', 'payment', { currency: value.currency, hasSecret: !!value.secretEnc });
  res.json({ payments: publicPaymentView(value) });
}));
r.post('/payments/test', wrap(async (req, res) => {
  const { value } = validatePaymentInput(req.body, await getStoredPayment());
  const key = value?.secretEnc ? decrypt(value.secretEnc) : '';
  if (!key) return res.json({ ok: false, message: 'Enter the Stripe secret key first' });
  try { await testStripeKey(key); res.json({ ok: true, message: `Stripe key works${key.startsWith('sk_test_') ? ' (test key: use Stripe test cards, no real money)' : ''}` }); }
  catch (e) { res.json({ ok: false, message: String(e.message).slice(0, 200) }); }
}));

// Browser push: turning it on creates the VAPID key pair once.
r.get('/push', wrap(async (_req, res) => res.json({ push: publicPushView(await getStoredPush()) })));
r.put('/push', wrap(async (req, res) => {
  const subject = String(req.body?.subject || '').trim();
  if (subject && !/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(subject)) throw new ApiError(400, 'Contact must be mailto:you@example.com or an https:// address');
  const v = await savePush({ enabled: !!req.body?.enabled, subject });
  res.json({ push: publicPushView(v) });
}));

// SMS gateway (Twilio or any HTTP gateway).
r.get('/sms', wrap(async (_req, res) => res.json({ sms: publicSmsView(await getStoredSms()) })));
r.put('/sms', wrap(async (req, res) => {
  const { value, error } = validateSmsInput(req.body, await getStoredSms());
  if (error) throw new ApiError(400, error);
  await saveSms(value);
  res.json({ sms: publicSmsView(value) });
}));
r.post('/sms/test', wrap(async (req, res) => {
  const { value, error } = validateSmsInput({ ...req.body, enabled: true }, await getStoredSms());
  if (error) throw new ApiError(400, error);
  const phone = String(req.body?.phone || req.user.phone || '');
  if (!normalisePhone(phone)) return res.json({ ok: false, message: 'Enter a phone number to send the test to (03xx xxxxxxx or +92...)' });
  try { const sent = await testSms(value, phone); res.json({ ok: sent, message: sent ? `Test SMS sent to ${normalisePhone(phone)}` : 'Fill in all the gateway fields first' }); }
  catch (e) { res.json({ ok: false, message: String(e.message).slice(0, 200) }); }
}));

// Semantic search (Python AI service + Atlas Vector Search).
r.get('/vector', wrap(async (_req, res) => {
  const counts = Object.fromEntries(await Promise.all([['products', Product], ['requests', BuyerRequest], ['help', HelpArticle]].map(async ([k, M]) => [k, { total: await M.estimatedDocumentCount(), indexed: await M.countDocuments({ embedding: { $exists: true } }) }])));
  res.json({ vector: publicVectorView(await getStoredVector()), counts, reindex: reindexStatus });
}));
r.put('/vector', wrap(async (req, res) => {
  const { value, error } = validateVectorInput(req.body, await getStoredVector());
  if (error) throw new ApiError(400, error);
  await saveVector(value);
  await audit(req.user._id, 'vector.settings.update', 'vector', { enabled: value.enabled, url: value.url });
  res.json({ vector: publicVectorView(value) });
}));
r.post('/vector/test', wrap(async (req, res) => {
  const { value, error } = validateVectorInput({ ...req.body, enabled: false }, await getStoredVector());
  if (error) throw new ApiError(400, error);
  if (!value.url) return res.json({ ok: false, message: 'Enter the AI service URL first' });
  try { const t = await testVector(value); await saveVector({ ...(await getStoredVector() || {}), dimensions: t.dimensions }); res.json({ ok: true, message: `Connected: ${t.model}, ${t.dimensions} dimensions` }); }
  catch (e) { res.json({ ok: false, message: String(e.message).slice(0, 200) }); }
}));
r.post('/vector/reindex', wrap(async (req, res) => {
  if (!(await vectorConfig())) throw new ApiError(409, 'Turn semantic search on and save first');
  res.json({ reindex: await reindexAll({ all: !!req.body?.all }) });
}));

// Platform-wide demand prediction for the admin dashboard.
r.get('/insights/demand', wrap(async (_req, res) => res.json(await platformDemand())));

r.get('/audit', wrap(async (_req, res) => res.json({ items: await AuditLog.find().sort('-createdAt').limit(50).populate('actor', 'name').lean() })));

export default r;
