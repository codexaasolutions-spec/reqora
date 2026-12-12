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

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (allowed[file.mimetype] ? cb(null, true) : cb(new ApiError(400, 'Only JPG, PNG or WebP images up to 3 MB are allowed'))),
});

// Stores the parsed file and records where it went for imageUrl().
// GridFS names come from random bytes and the validated MIME type, never from the client filename.
async function persist(req, _res, next) {
  if (!req.file) return next();
  if (cloudinaryEnabled()) {
    try { req.file.url = await uploadImage(req.file.buffer, req.file.mimetype); return next(); } catch (e) { return next(new ApiError(502, `Image upload failed: ${e.message}`)); }
  }
  const filename = crypto.randomBytes(12).toString('hex') + allowed[req.file.mimetype];
  const stream = bucket().openUploadStream(filename, { contentType: req.file.mimetype });
  stream.once('error', next);
  stream.once('finish', () => { req.file.filename = filename; next(); });
  stream.end(req.file.buffer);
}

export const upload = { single: (field) => [parser.single(field), persist] };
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
