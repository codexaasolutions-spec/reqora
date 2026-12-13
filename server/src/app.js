import { stores, banners } from './routes/stores.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { errorHandler } from './middleware/auth.js';
import { serveUpload } from './middleware/upload.js';
import auth from './routes/auth.js';
import catalog from './routes/catalog.js';
import requests from './routes/requests.js';
import offers, { sourcing } from './routes/offers.js';
import orders, { stripeWebhook } from './routes/orders.js';
import admin from './routes/admin.js';
import { notifications, dashboard, publicRoutes } from './routes/misc.js';
import { chats, reviews, disputes, reports, payouts } from './routes/social.js';
import ai from './routes/ai.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.join(here, '../../client/dist');

const app = express();
app.set('trust proxy', 1); // Railway and similar hosts sit behind one proxy; keeps rate limits per real client IP.
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https:'] } },
}));
app.use(cors({ origin: env.clientOrigin.split(','), credentials: true }));
app.use(compression()); // gzip JSON, JS, CSS and HTML
// Stripe signs the exact bytes it sends, so its webhook needs the raw body (registered before the JSON parser).
app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), stripeWebhook);
app.use(express.json({ limit: '1mb' }));
if (env.nodeEnv !== 'test') app.use(morgan('dev'));
// Uploaded file names never change, so browsers can cache them for a long time.
app.use('/uploads', express.static(path.join(here, '../uploads'), { maxAge: '30d', immutable: true }));
app.get('/uploads/:name', serveUpload); // user uploads stored in MongoDB

// Public catalogue reads are the same for every visitor: let browsers reuse them for a minute.
app.use(['/api/public', '/api/categories', '/api/products'], (req, res, next) => {
  if (req.method === 'GET' && !req.headers.authorization) res.set('Cache-Control', 'public, max-age=60');
  next();
});
app.get('/api/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
app.use('/api/auth', auth);
app.use('/api/ai', ai);
app.use('/api', catalog);               // /categories, /products...
app.use('/api/requests', requests);
app.use('/api/offers', offers);
app.use('/api/sourcing-offers', sourcing);
app.use('/api/orders', orders);
app.use('/api/notifications', notifications);
app.use('/api/dashboard', dashboard);
app.use('/api/public', publicRoutes);
app.use('/api/admin', admin);
app.use('/api/chats', chats);
app.use('/api/reviews', reviews);
app.use('/api/disputes', disputes);
app.use('/api/reports', reports);
app.use('/api/payouts', payouts);
app.use('/api/stores', stores);
app.use('/api/banners', banners);
app.use('/api', (_req, res) => res.status(404).json({ message: 'Endpoint not found' }));

// Production: serve the built React app from the same origin, with SPA fallback for client routes.
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  // Hashed build assets are cached for a year; index.html is always revalidated so new deploys show at once.
  app.use('/assets', express.static(path.join(clientDist, 'assets'), { maxAge: '1y', immutable: true }));
  app.use(express.static(clientDist, { index: false, maxAge: '1d' }));
  app.get('*', (req, res, next) => (req.path.startsWith('/uploads') ? next() : res.sendFile(path.join(clientDist, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } })));
}
app.use(errorHandler);
export default app;
