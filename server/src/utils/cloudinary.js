import crypto from 'crypto';

// Minimal Cloudinary client over its REST API (no SDK). Credentials come only from the environment:
// CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
const cfg = () => ({ name: process.env.CLOUDINARY_CLOUD_NAME, key: process.env.CLOUDINARY_API_KEY, secret: process.env.CLOUDINARY_API_SECRET });
export const cloudinaryEnabled = () => { const c = cfg(); return Boolean(c.name && c.key && c.secret); };

const sign = (params, secret) => crypto.createHash('sha1')
  .update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&') + secret).digest('hex');

async function call(action, params, file) {
  const c = cfg();
  const signed = { ...params, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  Object.entries(signed).forEach(([k, v]) => form.append(k, String(v)));
  form.append('api_key', c.key);
  form.append('signature', sign(signed, c.secret));
  if (file) form.append('file', file);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${c.name}/image/${action}`, { method: 'POST', body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message || `Cloudinary ${action} failed (${res.status})`);
  return json;
}

// Uploads an image buffer and returns its permanent https URL.
export async function uploadImage(buffer, mimetype) {
  const out = await call('upload', { folder: 'reqora/uploads' }, new Blob([buffer], { type: mimetype }));
  return out.secure_url;
}

// Deletes an uploaded image by its delivery URL (best effort; demo photos are never deleted).
export async function deleteImage(url) {
  const c = cfg();
  const m = String(url).match(new RegExp(`res\\.cloudinary\\.com/${c.name}/image/upload/(?:[^/]*,[^/]*/)?(?:v\\d+/)?(.+)\\.[a-z0-9]+$`, 'i'));
  if (!m || m[1].startsWith('reqora/demo/')) return;
  await call('destroy', { public_id: m[1] }).catch(() => {});
}

// Cloudinary URL for a bundled demo photo, e.g. demoUrl('camera').
export const demoUrl = (name) => `https://res.cloudinary.com/${cfg().name}/image/upload/reqora/demo/${name}.jpg`;
