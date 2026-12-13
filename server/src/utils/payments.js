import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Setting } from '../models/index.js';
import { encrypt, decrypt } from './ai-settings.js';

// Live card payments through Stripe Checkout (hosted payment page: card details never touch REQORA).
// Keys are entered in Admin -> Settings -> Online payments and stored encrypted (Setting key "payment").
// Payment modes (Admin -> Settings): off = cash on delivery only; test = JazzCash, Easypaisa and card are simulated;
// live = card through Stripe (JazzCash / Easypaisa need their own merchant accounts and stay off in live mode).
const KEY = 'payment';
const API = 'https://api.stripe.com/v1';

export async function getStoredPayment() {
  if (mongoose.connection.readyState !== 1) return null;
  return (await Setting.findOne({ key: KEY }).lean())?.value || null;
}
export function publicPaymentView(v) {
  const secret = v?.secretEnc ? decrypt(v.secretEnc) : '';
  return {
    provider: 'stripe', currency: v?.currency || 'pkr',
    hasSecret: !!v?.secretEnc, secretHint: secret ? `••••${secret.slice(-4)}` : '', secretUnreadable: !!v?.secretEnc && !secret,
    hasWebhookSecret: !!v?.webhookEnc,
  };
}
export function validatePaymentInput(body, previous) {
  const currency = String(body?.currency || previous?.currency || 'pkr').trim().toLowerCase();
  if (!/^[a-z]{3}$/.test(currency)) return { error: 'Currency must be a 3-letter code such as pkr or usd' };
  const value = { ...(previous || {}), currency };
  const clean = (x) => String(x || '').trim().replace(/^["']|["']$/g, '').slice(0, 300);
  if (body?.clearSecret) { delete value.secretEnc; delete value.webhookEnc; }
  if (clean(body?.secretKey)) value.secretEnc = encrypt(clean(body.secretKey));
  if (clean(body?.webhookSecret)) value.webhookEnc = encrypt(clean(body.webhookSecret));
  return { value };
}
export async function savePayment(value) {
  await Setting.findOneAndUpdate({ key: KEY }, { value }, { upsert: true });
}

async function secretKey() {
  const v = await getStoredPayment();
  return v?.secretEnc ? decrypt(v.secretEnc) : '';
}
export async function stripeReady() { return !!(await secretKey()); }

// Which online methods a buyer can pick right now.
export function PAYABLE_ONLINE(mode, ready) {
  if (mode === 'test') return ['jazzcash', 'easypaisa', 'card'];
  if (mode === 'live' && ready) return ['card'];
  return [];
}

// Nested objects become Stripe's form keys: line_items[0][price_data][currency]=pkr
function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out); else out.append(key, String(v));
  }
  return out;
}
async function stripe(method, path, body, key) {
  const k = key || await secretKey();
  if (!k) throw new Error('Card payments are not set up');
  const res = await fetch(`${API}${path}`, {
    method, headers: { Authorization: `Bearer ${k}`, ...(body && { 'Content-Type': 'application/x-www-form-urlencoded' }) },
    body: body ? form(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Stripe returned HTTP ${res.status}`);
  return data;
}

// One Checkout page for all orders of a cart (one line per seller order). Amounts are in the smallest unit.
export async function createCheckout({ orders, email, baseUrl }) {
  const { currency = 'pkr' } = (await getStoredPayment()) || {};
  const ids = orders.map((o) => String(o._id)).join(',');
  return stripe('POST', '/checkout/sessions', {
    mode: 'payment',
    success_url: `${baseUrl}/pay?orders=${ids}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/pay?orders=${ids}&cancelled=1`,
    customer_email: email || undefined,
    metadata: { orders: ids },
    line_items: Object.fromEntries(orders.map((o, i) => [i, {
      quantity: 1,
      price_data: { currency, unit_amount: Math.round(Number(o.total) * 100), product_data: { name: `Order ${o.orderNumber}: ${String(o.item?.title || '').slice(0, 80)}` } },
    }])),
  });
}
export const retrieveCheckout = (id) => stripe('GET', `/checkout/sessions/${encodeURIComponent(id)}`);
export const testStripeKey = (key) => stripe('GET', '/balance', null, key);

// Stripe-Signature: t=timestamp,v1=hex(HMAC-SHA256(secret, `${t}.${rawBody}`)), checked within 5 minutes.
export function verifyStripeSignature(raw, header, secret, now = Date.now()) {
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.split('=')).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  const sigs = String(header || '').split(',').filter((p) => p.trim().startsWith('v1=')).map((p) => p.trim().slice(3));
  if (!parts.t || !sigs.length || !secret) return false;
  if (Math.abs(now / 1000 - Number(parts.t)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${raw}`).digest('hex');
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}
export async function webhookSecret() {
  const v = await getStoredPayment();
  return v?.webhookEnc ? decrypt(v.webhookEnc) : '';
}
