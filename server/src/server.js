import mongoose from 'mongoose';
import { env } from './config/env.js';
import app from './app.js';

mongoose.connect(env.mongoUri)
  .then(() => {
    console.log('MongoDB connected');
    app.listen(env.port, () => console.log(`REQORA API running on http://localhost:${env.port}`));
  })
  .catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
