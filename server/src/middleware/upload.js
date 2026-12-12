import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { ApiError } from '../utils/helpers.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');
const allowed = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

export const upload = multer({
  storage: multer.diskStorage({
    destination: dir,
    // Extension is derived from the validated MIME type, never from the client filename.
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + allowed[file.mimetype]),
  }),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (allowed[file.mimetype] ? cb(null, true) : cb(new ApiError(400, 'Only JPG, PNG or WebP images up to 3 MB are allowed'))),
});
export const imageUrl = (file) => (file ? `/uploads/${file.filename}` : undefined);
