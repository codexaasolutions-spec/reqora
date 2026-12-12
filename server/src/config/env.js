import dotenv from 'dotenv';
dotenv.config();
export const env = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/reqora',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@reqora.test',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
};
if (!env.jwtSecret) {
  console.error('FATAL: JWT_SECRET is not set. Copy server/.env.example to server/.env and set it.');
  process.exit(1);
}
