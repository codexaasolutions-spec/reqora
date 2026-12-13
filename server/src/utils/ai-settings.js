import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Setting } from '../models/index.js';
import { env } from '../config/env.js';
import { getAIConfig, AI_PROVIDERS } from '../config/ai.js';

// AI settings are managed from the admin panel and stored in Mongo (Setting key "ai").
// The API key is encrypted at rest (AES-256-GCM, key derived from JWT_SECRET) and never sent back to the browser.
// Railway env vars (AI_PROVIDER, AI_MODEL, AI_API_KEY...) still work as a fallback when nothing is saved in admin.
const KEY = 'ai';
const secret = () => crypto.createHash('sha256').update(`${env.jwtSecret}:reqora-ai`).digest();

export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', secret(), iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}
export function decrypt(blob) {
  try {
    const [iv, tag, data] = String(blob).split('.').map((s) => Buffer.from(s, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', secret(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString('utf8');
  } catch { return ''; } // JWT_SECRET changed: the admin must enter the key again
}

export async function getStoredAI() {
  if (mongoose.connection.readyState !== 1) return null;
  return (await Setting.findOne({ key: KEY }).lean())?.value || null;
}

// Turns stored admin values into the same shape getAIConfig() reads from env vars.
export function configFromStored(v) {
  if (!v?.provider) return null;
  if (v.enabled === false) return null;
  return getAIConfig({ AI_PROVIDER: v.provider, AI_MODEL: v.model, AI_FAST_MODEL: v.fastModel, AI_API_KEY: v.keyEnc ? decrypt(v.keyEnc) : '', AI_BASE_URL: v.baseUrl, AI_TIMEOUT_MS: v.timeoutMs });
}

let cache = { at: 0, value: undefined };
export const clearAICache = () => { cache = { at: 0, value: undefined }; };

// The configuration every AI feature uses. Admin settings win; otherwise env vars; otherwise null ("AI unavailable").
export async function aiConfig() {
  if (cache.value !== undefined && Date.now() - cache.at < 30000) return cache.value;
  let value;
  try {
    const stored = await getStoredAI();
    value = stored?.provider ? configFromStored(stored) : getAIConfig();
  } catch { value = getAIConfig(); }
  cache = { at: Date.now(), value };
  return value;
}

// What the admin page sees: never the key itself, only whether one is saved and its last 4 characters.
export function publicView(v) {
  const key = v?.keyEnc ? decrypt(v.keyEnc) : '';
  return {
    provider: v?.provider || '', model: v?.model || '', fastModel: v?.fastModel || '', baseUrl: v?.baseUrl || '',
    timeoutMs: v?.timeoutMs || 8000, enabled: v?.enabled !== false,
    hasKey: !!key, keyHint: key ? `••••${key.slice(-4)}` : '', keyUnreadable: !!v?.keyEnc && !key,
  };
}

export function validateAIInput(body, previous) {
  const provider = String(body?.provider || '').toLowerCase().trim();
  if (provider && !AI_PROVIDERS[provider]) return { error: 'Choose a provider from the list' };
  const baseUrl = String(body?.baseUrl || '').trim();
  if (baseUrl && !/^https?:\/\/[^\s]+$/i.test(baseUrl)) return { error: 'Base URL must start with http:// or https://' };
  const timeoutMs = Math.min(60000, Math.max(2000, Number(body?.timeoutMs) || 8000));
  const value = {
    provider, model: String(body?.model || '').trim().slice(0, 120), fastModel: String(body?.fastModel || '').trim().slice(0, 120),
    baseUrl: baseUrl.slice(0, 300), timeoutMs, enabled: body?.enabled !== false, keyEnc: previous?.keyEnc || '',
  };
  if (body?.clearKey) value.keyEnc = '';
  // Any key format is accepted (no prefix or character rules); only surrounding spaces/quotes from copy-paste are removed.
  const newKey = typeof body?.apiKey === 'string' ? body.apiKey.trim().replace(/^["']+|["']+$/g, '').trim() : '';
  if (newKey) value.keyEnc = encrypt(newKey.slice(0, 4000));
  return { value };
}

export async function saveAI(value) {
  await Setting.updateOne({ key: KEY }, { value }, { upsert: true });
  clearAICache();
}
