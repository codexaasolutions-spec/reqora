import mongoose from 'mongoose';
import { Setting, Product, BuyerRequest, HelpArticle } from '../models/index.js';
import { encrypt, decrypt } from './ai-settings.js';

// Semantic search: the Python AI service (ai-service/, FastAPI + Sentence Transformers) turns text into vectors,
// they are stored in each document's `embedding`, and MongoDB Atlas Vector Search ($vectorSearch) finds the
// nearest ones. Configured in Admin -> Settings -> Semantic search (Setting key "vector", token encrypted).
// Without an Atlas vector index (or on a local MongoDB) the vectors are compared here instead.
// Every caller falls back to keyword search when this returns null.
const KEY = 'vector';
export const VECTOR_INDEX = 'reqora_vector';
const MIN_SCORE = 0.3; // cosine similarity below this is treated as unrelated
let cache = null; let cachedAt = 0;

export async function getStoredVector() {
  if (mongoose.connection.readyState !== 1) return null;
  return (await Setting.findOne({ key: KEY }).lean())?.value || null;
}
export function publicVectorView(v) {
  return { enabled: !!v?.enabled, url: v?.url || '', hasToken: !!v?.tokenEnc, index: v?.index || VECTOR_INDEX, dimensions: v?.dimensions || null };
}
export function validateVectorInput(body, previous) {
  const url = String(body?.url || '').trim().replace(/\/+$/, '');
  if (url && !/^https?:\/\/\S+$/i.test(url)) return { error: 'Service URL must start with http:// or https://' };
  if (body?.enabled && !url) return { error: 'Enter the AI service URL first' };
  const index = String(body?.index || VECTOR_INDEX).trim().slice(0, 100) || VECTOR_INDEX;
  const value = { ...(previous || {}), enabled: !!body?.enabled, url, index };
  if (body?.clearToken) delete value.tokenEnc;
  if (typeof body?.token === 'string' && body.token.trim()) value.tokenEnc = encrypt(body.token.trim().slice(0, 300));
  return { value };
}
export async function saveVector(value) { await Setting.findOneAndUpdate({ key: KEY }, { value }, { upsert: true }); cache = null; }

export async function vectorConfig() {
  if (cache !== null && Date.now() - cachedAt < 30000) return cache;
  const v = await getStoredVector();
  cache = v?.enabled && v.url ? { url: v.url, token: v.tokenEnc ? decrypt(v.tokenEnc) : '', index: v.index || VECTOR_INDEX } : false;
  cachedAt = Date.now();
  return cache;
}

async function call(c, path, body) {
  const res = await fetch(`${c.url}${path}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(body ? 20000 : 10000),
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(c.token && { Authorization: `Bearer ${c.token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || `AI service returned HTTP ${res.status}`);
  return data;
}
export async function embed(texts, override) {
  const c = override || await vectorConfig();
  if (!c) return null;
  const data = await call(c, '/embed', { texts: texts.map((t) => String(t || '').slice(0, 2000) || ' ') });
  return Array.isArray(data.vectors) ? data.vectors : null;
}
export async function testVector(value) {
  const c = { url: value.url, token: value.tokenEnc ? decrypt(value.tokenEnc) : '' };
  const health = await call(c, '/health');
  const [v] = (await embed(['test laptop'], c)) || [];
  if (!v?.length) throw new Error('The service did not return a vector');
  return { model: health.model, dimensions: v.length };
}

export const TEXT = {
  product: (p) => [p.name, p.brand, p.description].filter(Boolean).join('. '),
  request: (r) => [r.title, r.brand, r.description].filter(Boolean).join('. '),
  help: (a) => [a.title, (a.tags || []).join(', '), a.body].filter(Boolean).join('. '),
};
const MODELS = { product: Product, request: BuyerRequest, help: HelpArticle };

// Stores the vector for one document (called after create/update; errors are ignored).
export async function indexDoc(kind, doc) {
  try {
    if (!(await vectorConfig())) return;
    const [v] = (await embed([TEXT[kind](doc)])) || [];
    if (v?.length) await MODELS[kind].updateOne({ _id: doc._id }, { $set: { embedding: v } });
  } catch (e) { console.error('vector index failed', e.message); }
}

// Admin "Index everything": embeds every document that has no vector yet, 32 at a time, in the background.
export const reindexStatus = { running: false, done: 0, failed: 0, error: '' };
export async function reindexAll({ all = false } = {}) {
  if (reindexStatus.running) return reindexStatus;
  Object.assign(reindexStatus, { running: true, done: 0, failed: 0, error: '', startedAt: new Date() });
  (async () => {
    try {
      for (const [kind, M] of Object.entries(MODELS)) {
        const filter = all ? {} : { embedding: { $exists: false } };
        let lastId = null;
        for (;;) {
          const batch = await M.find({ ...filter, ...(lastId && { _id: { $gt: lastId } }) }).sort('_id').limit(32).lean();
          if (!batch.length) break;
          lastId = batch[batch.length - 1]._id;
          try {
            const vectors = await embed(batch.map((d) => TEXT[kind](d)));
            await Promise.all(batch.map((d, i) => (vectors?.[i]?.length ? M.updateOne({ _id: d._id }, { $set: { embedding: vectors[i] } }) : null)));
            reindexStatus.done += batch.length;
          } catch (e) { reindexStatus.failed += batch.length; reindexStatus.error = e.message; }
        }
      }
    } finally { reindexStatus.running = false; reindexStatus.finishedAt = new Date(); }
  })();
  return reindexStatus;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length && i < b.length; i += 1) s += a[i] * b[i]; return s; };

// Nearest documents to a vector. Tries Atlas $vectorSearch, then an in-app comparison over up to 3000 documents.
// Returns lean documents with `_score` (cosine, -1..1), best first.
export async function nearest(kind, vector, { filter = {}, limit = 8, minScore = MIN_SCORE } = {}) {
  const M = MODELS[kind]; const c = await vectorConfig();
  try {
    const rows = await M.aggregate([
      { $vectorSearch: { index: c?.index || VECTOR_INDEX, path: 'embedding', queryVector: vector, numCandidates: Math.max(150, limit * 25), limit: limit * 6 } },
      { $addFields: { _score: { $meta: 'vectorSearchScore' } } },
      { $match: filter },
      { $project: { embedding: 0 } },
      { $limit: limit },
    ]);
    // Atlas reports cosine as (1 + cos) / 2.
    const out = rows.map((r) => ({ ...r, _score: 2 * r._score - 1 })).filter((r) => r._score >= minScore);
    if (rows.length) return out;
  } catch { /* not Atlas, or no vector index yet: compare here */ }
  const docs = await M.find({ ...filter, embedding: { $exists: true } }).select('+embedding').sort('-createdAt').limit(3000).lean();
  return docs.map((d) => { const { embedding, ...rest } = d; return { ...rest, _score: dot(vector, embedding || []) }; })
    .filter((d) => d._score >= minScore).sort((a, b) => b._score - a._score).slice(0, limit);
}

// Semantic search by text. null = semantic search is off or failed (use keyword search instead).
export async function semanticSearch(kind, text, opts) {
  try {
    if (!(await vectorConfig()) || !String(text || '').trim()) return null;
    const [v] = (await embed([text])) || [];
    return v?.length ? await nearest(kind, v, opts) : null;
  } catch (e) { console.error('semantic search failed', e.message); return null; }
}
