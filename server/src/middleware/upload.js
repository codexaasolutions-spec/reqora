import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import { ApiError } from '../utils/helpers.js';
import { cloudinaryEnabled, uploadImage, deleteImage } from '../utils/cloudinary.js';

// Uploaded images go to Cloudinary when it is configured (fast CDN, permanent URLs), otherwise to
// MongoDB GridFS. Never to local disk: hosts such as Railway wipe it on every deploy.
// Bundled demo photos still live on disk in server/uploads/demo.
const diskDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');
const allowed = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });

const imageFilter = (_req, file, cb) => (allowed[file.mimetype] ? cb(null, true) : cb(new ApiError(400, 'Only JPG, PNG or WebP images up to 3 MB are allowed')));
const parser = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 }, fileFilter: imageFilter });

// Product forms send a main image plus up to 5 gallery images.
const GALLERY_MAX = 5;
const multiParser = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 + GALLERY_MAX }, fileFilter: imageFilter });

// Stores one parsed file (Cloudinary, else GridFS) and records where it went on the file object.
// GridFS names come from random bytes and the validated MIME type, never from the client filename.
async function store(file) {
  if (cloudinaryEnabled()) {
    try { file.url = await uploadImage(file.buffer, file.mimetype); return; } catch (e) { throw new ApiError(502, `Image upload failed: ${e.message}`); }
  }
  const filename = crypto.randomBytes(12).toString('hex') + allowed[file.mimetype];
  await new Promise((resolve, reject) => {
    const stream = bucket().openUploadStream(filename, { contentType: file.mimetype });
    stream.once('error', reject);
    stream.once('finish', resolve);
    stream.end(file.buffer);
  });
  file.filename = filename;
}

async function persist(req, _res, next) {
  if (!req.file) return next();
  try { await store(req.file); next(); } catch (e) { next(e); }
}

// Main image becomes req.file; gallery uploads become req.galleryUrls.
async function persistProduct(req, _res, next) {
  try {
    const main = req.files?.image?.[0]; const extra = req.files?.gallery || [];
    for (const f of [main, ...extra].filter(Boolean)) await store(f);
    if (main) req.file = main;
    req.galleryUrls = extra.map(imageUrl);
    next();
  } catch (e) { next(e); }
}

export const upload = {
  single: (field) => [parser.single(field), persist],
  product: () => [multiParser.fields([{ name: 'image', maxCount: 1 }, { name: 'gallery', maxCount: GALLERY_MAX }]), persistProduct],
};
export { GALLERY_MAX };
export const imageUrl = (file) => (file ? file.url || `/uploads/${file.filename}` : undefined);

// The image for a create/update: an uploaded file wins, otherwise a pasted https image URL (body.imageUrl).
export function pickImage(req) {
  if (req.file) return imageUrl(req.file);
  const u = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  if (!u) return undefined;
  if (u.length > 1000 || !/^https:\/\/[^\s"'<>]+$/i.test(u)) throw new ApiError(400, 'Image URL must be a valid https:// link');
  return u;
}

// GET /uploads/:name for images stored in GridFS (disk files are served by express.static first).
export async function serveUpload(req, res, next) {
  try {
    const name = path.basename(req.params.name);
    const [file] = await bucket().find({ filename: name }).limit(1).toArray();
    if (!file) return res.status(404).end();
    res.set({ 'Content-Type': file.contentType || 'application/octet-stream', 'Content-Length': file.length, 'Cache-Control': 'public, max-age=2592000, immutable' });
    bucket().openDownloadStream(file._id).on('error', next).pipe(res);
  } catch (e) { next(e); }
}

// Best-effort removal of an image that is no longer referenced.
export async function removeUpload(url) {
  if (url && url.includes('res.cloudinary.com')) { await deleteImage(url); return; }
  if (!url || !url.startsWith('/uploads/') || url.startsWith('/uploads/demo/')) return;
  const name = path.basename(url);
  try {
    const files = await bucket().find({ filename: name }).toArray();
    await Promise.all(files.map((f) => bucket().delete(f._id)));
  } catch { /* already gone */ }
  fs.unlink(path.join(diskDir, name), () => {});
}
