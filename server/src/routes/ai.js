import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { protect, allow, optionalAuth } from '../middleware/auth.js';
import { ApiError, wrap } from '../utils/helpers.js';
import { assistantReply, validateMessages } from '../utils/assistant.js';
import { extractRequestFields } from '../utils/extract.js';

const r = Router();
r.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
// Per user (or per IP for guests): 20 AI calls every 10 minutes.
const limit = rateLimit({
  windowMs: 10 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => (req.user ? `u:${req.user._id}` : `ip:${req.ip}`),
  message: { code: 'AI_RATE_LIMIT', message: 'Too many messages. Please wait a few minutes and try again.' },
});

// Assistant: works for guests; signed-in users also get their own orders and requests.
r.post('/chat', optionalAuth, limit, wrap(async (req, res) => {
  const messages = validateMessages(req.body);
  res.json(await assistantReply(messages, req.user || null));
}));

// Buyer wizard step 1: suggested fields from the description. Never submits anything.
r.post('/extract-request', protect, allow('buyer'), limit, wrap(async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (text.length < 5 || text.length > 2000) throw new ApiError(400, 'Describe what you need in 5–2000 characters');
  const fields = await extractRequestFields(text);
  res.json(fields ? { ok: true, fields } : { ok: false, reason: 'AI unavailable' });
}));

export default r;
