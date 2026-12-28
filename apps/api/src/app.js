/**
 * @file Express Application Setup
 * @description Central app configuration with all middleware and routes
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { requestId } = require('./middleware/requestId');
const errorHandler = require('./middleware/errorHandler');

// Route imports
const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/user.routes');
const societyRoutes = require('./modules/societies/society.routes');
const machineRoutes = require('./modules/machines/machine.routes');
const bookingRoutes = require('./modules/bookings/booking.routes');
const maintenanceRoutes = require('./modules/maintenance/maintenance.routes');
const notificationRoutes = require('./modules/notifications/notification.routes');
const analyticsRoutes = require('./modules/analytics/analytics.routes');
const auditRoutes = require('./modules/audit/audit.routes');

const app = express();
app.set('trust proxy', 1);

// ─── Security & Parsing Middleware ─────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: config.cors.origin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Request-Id',
    'X-Idempotency-Key',
    'X-Requested-With',
    'X-CSRF-Protection',
  ],
}));
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Logging & Request ID ──────────────────────────────────────
app.use(requestId);
if (config.env !== 'test') {
  app.use(morgan('short'));
}

// ─── Health Checks ─────────────────────────────────────────────
app.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Smart Society Laundry & Machine Tracking Hub API',
    health: '/health',
    ready: '/ready',
    docs: '/api/docs',
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime() });
});

app.get('/ready', async (_req, res) => {
  const mongoose = require('mongoose');
  const { getRedis } = require('./config/redis');
  const dbReady = mongoose.connection.readyState === 1;
  const redis = getRedis();
  let redisReady = false;
  try {
    if (redis) { await redis.ping(); redisReady = true; }
  } catch (_e) { /* redis not available */ }

  const ready = dbReady;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    services: { database: dbReady ? 'connected' : 'disconnected', redis: redisReady ? 'connected' : 'disconnected' },
  });
});

// ─── Server Time Endpoint ──────────────────────────────────────
app.get('/api/v1/time', (_req, res) => {
  res.json({ serverTime: new Date().toISOString() });
});

// ─── DB Readiness Guard ────────────────────────────────────────
app.use('/api/v1', (req, res, next) => {
  const mongoose = require('mongoose');
  if (config.env !== 'test' && mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database connection is initializing or temporarily unavailable. Please retry in a few seconds.',
      code: 'DB_UNAVAILABLE',
    });
  }
  next();
});

// ─── API Routes ────────────────────────────────────────────────
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/societies', societyRoutes);
app.use('/api/v1/machines', machineRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/maintenance', maintenanceRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/audit', auditRoutes);

// ─── Swagger Docs ──────────────────────────────────────────────
try {
  const { setupSwagger } = require('./config/swagger');
  setupSwagger(app, '/api/docs');
} catch (err) {
  console.warn('Swagger docs not available:', err.message);
}

// ─── 404 Handler ───────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ─── Error Handler ─────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;
