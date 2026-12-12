import mongoose from 'mongoose';
import { env } from './config/env.js';
import app from './app.js';
import { Product, BuyerRequest } from './models/index.js';
import { demoUrl } from './utils/cloudinary.js';
import { runRequestJobs } from './routes/requests.js';
import { initRealtime } from './utils/realtime.js';

// One-time, idempotent: point bundled demo photos at their Cloudinary copies (CDN, survives redeploys).
async function moveDemoImagesToCloudinary() {
  if (!process.env.CLOUDINARY_CLOUD_NAME) return;
  for (const Model of [Product, BuyerRequest]) {
    const docs = await Model.find({ image: /^\/uploads\/demo\// }).select('image').lean();
    for (const d of docs) {
      const name = d.image.replace(/^\/uploads\/demo\//, '').replace(/\.[a-z]+$/i, '');
      await Model.updateOne({ _id: d._id }, { image: demoUrl(name) });
    }
    if (docs.length) console.log(`Moved ${docs.length} ${Model.modelName} images to Cloudinary`);
  }
}

mongoose.connect(env.mongoUri)
  .then(() => {
    console.log('MongoDB connected');
    moveDemoImagesToCloudinary().catch((e) => console.error('Demo image move failed:', e.message));
    // Automatic escalation to suppliers and request expiry, checked every 10 minutes.
    const jobs = () => runRequestJobs().catch((e) => console.error('Request jobs failed:', e.message));
    setTimeout(jobs, 15000); setInterval(jobs, 10 * 60 * 1000);
    const server = app.listen(env.port, () => console.log(`REQORA API running on http://localhost:${env.port}`));
    initRealtime(server);
  })
  .catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
