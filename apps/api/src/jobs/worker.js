/**
 * @file BullMQ Worker
 * @description Processes background jobs from all queues
 */

const { Worker } = require('bullmq');
const config = require('../config');
const { connectDB } = require('../config/database');
const { connectRedis } = require('../config/redis');
const logger = require('../utils/logger');
const {
  holdExpirationProcessor,
  cycleCompletionProcessor,
  cleanupProcessor,
  bookingReminderProcessor,
  notificationProcessor,
  faultEvaluationProcessor,
} = require('./processors');

const isUpstash = config.redis.host && config.redis.host.includes('upstash.io');
const redisConnection = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password || undefined,
  maxRetriesPerRequest: null,
  ...(isUpstash ? { tls: {} } : {}),
};

const workerOpts = {
  connection: redisConnection,
  concurrency: 5,
  limiter: { max: 50, duration: 1000 },
};

function createWorkerWithErrorHandling(name, processor) {
  const worker = new Worker(name, processor, workerOpts);

  worker.on('completed', (job) => {
    logger.debug(`Job completed: ${name}/${job.id}`);
  });

  worker.on('failed', (job, err) => {
    logger.error(`Job failed: ${name}/${job?.id} - ${err.message}`);
  });

  worker.on('error', (err) => {
    logger.error(`Worker error (${name}): ${err.message}`);
  });

  return worker;
}

async function startWorkers() {
  try {
    await connectDB();
    await connectRedis();

    const workers = [
      createWorkerWithErrorHandling('hold-expiration', holdExpirationProcessor),
      createWorkerWithErrorHandling('cycle-completion', cycleCompletionProcessor),
      createWorkerWithErrorHandling('cleanup', cleanupProcessor),
      createWorkerWithErrorHandling('booking-reminder', bookingReminderProcessor),
      createWorkerWithErrorHandling('notifications', notificationProcessor),
      createWorkerWithErrorHandling('fault-evaluation', faultEvaluationProcessor),
    ];

    logger.info(`${workers.length} BullMQ workers started`);

    // Schedule recurring cleanup job
    const { cleanupQueue } = require('./queues');
    await cleanupQueue.add('periodic-cleanup', {}, {
      repeat: { every: 60000 }, // Every minute
      removeOnComplete: true,
      removeOnFail: false,
    });

    logger.info('Recurring cleanup job scheduled');

    // Graceful shutdown
    const shutdown = async () => {
      logger.info('Shutting down workers...');
      await Promise.all(workers.map((w) => w.close()));
      process.exit(0);
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    logger.error(`Worker startup failed: ${err.message}`);
    process.exit(1);
  }
}

startWorkers();
