import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { errorHandler } from './middleware/auth.js';
import auth from './routes/auth.js';
import catalog from './routes/catalog.js';
import requests from './routes/requests.js';
import offers, { sourcing } from './routes/offers.js';
import orders from './routes/orders.js';
import admin from './routes/admin.js';
import { notifications, dashboard, publicRoutes } from './routes/misc.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.join(here, '../../client/dist');

const app = express();
app.set('trust proxy', 1); // Railway and similar hosts sit behind one proxy; keeps rate limits per real client IP.
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:'] } },
}));
app.use(cors({ origin: env.clientOrigin.split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));
if (env.nodeEnv !== 'test') app.use(morgan('dev'));
app.use('/uploads', express.static(path.join(here, '../uploads')));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
app.use('/api/auth', auth);
app.use('/api', catalog);               // /categories, /products...
app.use('/api/requests', requests);
app.use('/api/offers', offers);
app.use('/api/sourcing-offers', sourcing);
app.use('/api/orders', orders);
app.use('/api/notifications', notifications);
app.use('/api/dashboard', dashboard);
app.use('/api/public', publicRoutes);
app.use('/api/admin', admin);
app.use('/api', (_req, res) => res.status(404).json({ message: 'Endpoint not found' }));

// Production: serve the built React app from the same origin, with SPA fallback for client routes.
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => (req.path.startsWith('/uploads') ? next() : res.sendFile(path.join(clientDist, 'index.html'))));
}
app.use(errorHandler);
export default app;
