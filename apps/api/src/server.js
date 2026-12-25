/**
 * @file Server Entry Point
 * @description Connects to DB/Redis, starts HTTP + Socket.IO, resilient startup & graceful shutdown
 */

const http = require('http');
const app = require('./app');
const config = require('./config');
const { connectDB, disconnectDB } = require('./config/database');
const { connectRedis, disconnectRedis } = require('./config/redis');
const { initializeSocket } = require('./sockets');
const { initQueues } = require('./jobs/queues');
const logger = require('./utils/logger');

const server = http.createServer(app);
let dbRetryTimer = null;
let statusSyncInterval = null;
let listenRetries = 0;
const MAX_LISTEN_RETRIES = 5;

async function connectDatabaseWithRetry() {
  try {
    await connectDB();
  } catch (err) {
    logger.error(`MongoDB connection failed: ${err.message}. Retrying in 5 seconds...`);
    dbRetryTimer = setTimeout(connectDatabaseWithRetry, 5000);
  }
}

function listenWithRetry() {
  server.listen(config.port, () => {
    listenRetries = 0;
    logger.info(`🚀 Server running on port ${config.port} [${config.env}]`);
    logger.info(`📚 API docs: http://localhost:${config.port}/api/docs`);
    logger.info(`❤️  Health: http://localhost:${config.port}/health`);
  });
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && listenRetries < MAX_LISTEN_RETRIES) {
    listenRetries += 1;
    logger.warn(`Port ${config.port} is busy (attempt ${listenRetries}/${MAX_LISTEN_RETRIES}). Retrying in 1s...`);
    setTimeout(() => {
      server.close();
      listenWithRetry();
    }, 1000);
    return;
  }
  logger.error(`HTTP server error: ${err.message}`);
  process.exit(1);
});

async function start() {
  // Initialize Socket.IO and listen immediately so proxy/health endpoints are responsive
  initializeSocket(server);
  listenWithRetry();

  // Connect to MongoDB (with auto-retry on transient failure)
  await connectDatabaseWithRetry();

  // Start periodic time-based synchronization (booking cycles & scheduled maintenance)
  if (config.env !== 'test') {
    const mongoose = require('mongoose');
    const bookingService = require('./modules/bookings/booking.service');
    statusSyncInterval = setInterval(() => {
      if (mongoose.connection.readyState === 1) {
        bookingService.syncTimeBasedStatuses({ force: true }).catch((err) => {
          logger.debug(`Background status sync error: ${err.message}`);
        });
      }
    }, 15000);
    statusSyncInterval.unref();
  }

  // Connect to Redis (optional fallback)
  try {
    await connectRedis();
    initQueues();
  } catch (err) {
    logger.warn(`Redis connection failed: ${err.message}. App will run without Redis caching/holds.`);
  }
}

// ─── Graceful Shutdown ─────────────────────────────────────────
async function shutdown(signal, exitCode = 0) {
  logger.info(`${signal} received. Shutting down gracefully...`);
  if (dbRetryTimer) {
    clearTimeout(dbRetryTimer);
    dbRetryTimer = null;
  }
  if (statusSyncInterval) {
    clearInterval(statusSyncInterval);
    statusSyncInterval = null;
  }

  const forceTimer = setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(exitCode);
  }, 5000);
  forceTimer.unref();

  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }

  server.close(async () => {
    try {
      await disconnectDB();
      await disconnectRedis();
      logger.info('All connections closed. Exiting.');
      if (signal === 'SIGUSR2') {
        process.kill(process.pid, 'SIGUSR2');
      } else {
        process.exit(exitCode);
      }
    } catch (err) {
      logger.error(`Error during shutdown: ${err.message}`);
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.once('SIGUSR2', () => shutdown('SIGUSR2'));
process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled Rejection: ${reason}`);
});
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.message}`);
  process.exit(1);
});

start();
