import mongoose from 'mongoose';
import webpush from 'web-push';
import { Setting, PushSubscription } from '../models/index.js';
import { encrypt, decrypt } from './ai-settings.js';
import { env } from '../config/env.js';

// Browser push notifications (Web Push with VAPID). The admin turns it on in Admin -> Settings; the key pair is
// generated once and stored in Mongo (private key encrypted). Users enable it per device in their settings.
const KEY = 'push';
let cache = null; let cachedAt = 0;

export async function getStoredPush() {
  if (mongoose.connection.readyState !== 1) return null;
  return (await Setting.findOne({ key: KEY }).lean())?.value || null;
}
async function config() {
  if (cache && Date.now() - cachedAt < 30000) return cache;
  const v = await getStoredPush();
  cache = v?.enabled && v.publicKey && v.privateEnc ? { publicKey: v.publicKey, privateKey: decrypt(v.privateEnc), subject: v.subject } : null;
  cachedAt = Date.now();
  return cache;
}
export async function savePush({ enabled, subject }) {
  const prev = (await getStoredPush()) || {};
  const value = { ...prev, enabled: !!enabled, subject: String(subject || prev.subject || '').trim().slice(0, 200) };
  if (!value.publicKey || !decrypt(value.privateEnc || '')) {
    const keys = webpush.generateVAPIDKeys();
    value.publicKey = keys.publicKey; value.privateEnc = encrypt(keys.privateKey);
  }
  await Setting.findOneAndUpdate({ key: KEY }, { value }, { upsert: true });
  cache = null;
  return value;
}
export const publicPushView = (v) => ({ enabled: !!v?.enabled, subject: v?.subject || '', publicKey: v?.enabled ? v.publicKey : '' });
export async function pushPublicKey() { return (await config())?.publicKey || ''; }

export async function sendPush(user, message, link) {
  const c = await config();
  if (!c) return;
  const subs = await PushSubscription.find({ user }).lean();
  if (!subs.length) return;
  const subject = c.subject && /^(mailto:|https:)/.test(c.subject) ? c.subject : `mailto:${env.adminEmail}`;
  const payload = JSON.stringify({ title: 'REQORA', body: message.slice(0, 180), link: link || '/' });
  await Promise.all(subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { vapidDetails: { subject, publicKey: c.publicKey, privateKey: c.privateKey }, TTL: 86400 })
    .catch(async (e) => { if ([404, 410].includes(e.statusCode)) await PushSubscription.deleteOne({ _id: s._id }); })));
}
