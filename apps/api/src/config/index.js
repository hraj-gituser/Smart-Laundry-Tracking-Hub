const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

// Default server timezone to IST (Asia/Kolkata) so 24h slot generation & logs align with local society time even on UTC/US cloud hosts
if (!process.env.TZ) {
  process.env.TZ = 'Asia/Kolkata';
}

const config = {
  env: process.env.NODE_ENV || 'development',
  timezone: process.env.TZ,
  port: parseInt(process.env.PORT, 10) || 5000,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',

  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/smart-laundry?replicaSet=rs0',
    testUri: process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/smart-laundry-test?replicaSet=rs0',
  },

  redis: {
    host: (process.env.REDIS_HOST || 'localhost').replace(/^https?:\/\//i, '').replace(/\/$/, ''),
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-production',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production',
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  },

  bcrypt: {
    saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS, 10) || 12,
  },

  booking: {
    holdExpiryMinutes: parseInt(process.env.BOOKING_HOLD_EXPIRY_MINUTES, 10) || 5,
    maxAdvanceDays: parseInt(process.env.BOOKING_MAX_ADVANCE_DAYS, 10) || 7,
    cycleDurationMinutes: parseInt(process.env.BOOKING_CYCLE_DURATION_MINUTES, 10) || 40,
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000,
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,
    loginWindowMs: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS, 10) || 900000,
    loginMaxRequests: parseInt(process.env.LOGIN_RATE_LIMIT_MAX_REQUESTS, 10) || 10,
  },

  cors: {
    origin: (() => {
      const raw = process.env.CORS_ORIGIN || 'http://localhost:5173';
      const origins = raw
        .split(',')
        .map((o) => o.trim().replace(/\/+$/, ''))
        .filter(Boolean);
      return origins.length <= 1 ? origins[0] || 'http://localhost:5173' : origins;
    })(),
  },

  cookie: {
    domain: process.env.COOKIE_DOMAIN || 'localhost',
    secure: process.env.COOKIE_SECURE
      ? process.env.COOKIE_SECURE === 'true'
      : process.env.NODE_ENV === 'production',
    sameSite:
      process.env.COOKIE_SAME_SITE ||
      (process.env.NODE_ENV === 'production' ? 'none' : 'lax'),
  },

  logging: {
    level: process.env.LOG_LEVEL || 'debug',
  },

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT, 10) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'noreply@smartlaundry.local',
  },

  simulation: {
    enabled: process.env.ENABLE_MACHINE_SIMULATION === 'true',
  },
};

module.exports = config;
