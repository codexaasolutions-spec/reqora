import mongoose from 'mongoose';
import { Setting } from '../models/index.js';
import { encrypt, decrypt } from './ai-settings.js';

// SMS for the most important events (orders and payments). Admin -> Settings -> SMS:
//   twilio  = Twilio account SID + auth token + sender number
//   webhook = any HTTP SMS gateway (e.g. a local Pakistani provider): REQORA POSTs JSON {to, message}
//             with "Authorization: Bearer <token>" to the URL you give.
// Users opt in per account (Settings -> Notifications -> SMS) and need a phone number on their profile.
const KEY = 'sms';
export const SMS_TYPES = ['new_order', 'offer_accepted', 'order_update', 'payment_update', 'sourcing_accepted'];
let cache = null; let cachedAt = 0;

export async function getStoredSms() {
  if (mongoose.connection.readyState !== 1) return null;
  return (await Setting.findOne({ key: KEY }).lean())?.value || null;
}
export function publicSmsView(v) {
  return { enabled: !!v?.enabled, provider: v?.provider || 'twilio', accountSid: v?.accountSid || '', from: v?.from || '', url: v?.url || '', hasToken: !!v?.tokenEnc };
}
export function validateSmsInput(body, previous) {
  const provider = body?.provider === 'webhook' ? 'webhook' : 'twilio';
  const url = String(body?.url || '').trim();
  if (provider === 'webhook' && url && !/^https?:\/\/\S+$/i.test(url)) return { error: 'Gateway URL must start with http:// or https://' };
  const value = { ...(previous || {}), enabled: !!body?.enabled, provider, accountSid: String(body?.accountSid || '').trim().slice(0, 100), from: String(body?.from || '').trim().slice(0, 30), url: url.slice(0, 500) };
  if (typeof body?.token === 'string' && body.token.trim()) value.tokenEnc = encrypt(body.token.trim().slice(0, 300));
  return { value };
}
export async function saveSms(value) { await Setting.findOneAndUpdate({ key: KEY }, { value }, { upsert: true }); cache = null; }

async function config() {
  if (cache !== null && Date.now() - cachedAt < 30000) return cache;
  const v = await getStoredSms();
  cache = v?.enabled ? { ...v, token: v.tokenEnc ? decrypt(v.tokenEnc) : '' } : false;
  cachedAt = Date.now();
  return cache;
}
// Pakistani numbers: 03xx xxxxxxx -> +923xxxxxxxxx; other numbers must already start with +.
export function normalisePhone(p) {
  const d = String(p || '').replace(/[^\d+]/g, '');
  if (/^03\d{9}$/.test(d)) return `+92${d.slice(1)}`;
  if (/^923\d{9}$/.test(d)) return `+${d}`;
  return /^\+\d{8,15}$/.test(d) ? d : '';
}
export async function sendSms(phone, message, override) {
  const c = override || await config();
  const to = normalisePhone(phone);
  if (!c || !to) return false;
  const text = message.slice(0, 300);
  const signal = AbortSignal.timeout(10000);
  let res;
  if (c.provider === 'webhook') {
    if (!c.url) return false;
    res = await fetch(c.url, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...(c.token && { Authorization: `Bearer ${c.token}` }) }, body: JSON.stringify({ to, message: text }) });
  } else {
    if (!c.accountSid || !c.token || !c.from) return false;
    res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(c.accountSid)}/Messages.json`, {
      method: 'POST', signal,
      headers: { Authorization: `Basic ${Buffer.from(`${c.accountSid}:${c.token}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: c.from, Body: text }),
    });
  }
  if (!res.ok) throw new Error(`SMS gateway returned HTTP ${res.status}`);
  return true;
}
export async function testSms(value, phone) {
  return sendSms(phone, 'REQORA test SMS: SMS notifications are working.', { ...value, token: value.tokenEnc ? decrypt(value.tokenEnc) : '' });
}
