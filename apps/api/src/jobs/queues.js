/**
 * @file BullMQ Queue Definitions
 */

const { Queue } = require('bullmq');
const config = require('../config');
const { getRedis } = require('../config/redis');
const logger = require('../utils/logger');

const isUpstash = config.redis.host && config.redis.host.includes('upstash.io');
const redisConnection = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password || undefined,
  maxRetriesPerRequest: null,
  ...(isUpstash ? { tls: {} } : {}),
};

const queues = {};

function createSafeQueue(name) {
  return {
    name,
    async add(jobName, data, opts) {
      if (config.env === 'test' || !getRedis()) {
        logger.debug(`Redis/test mode; skipping queue.add(${name}/${jobName})`);
        return null;
      }
      if (!queues[name]) {
        const q = new Queue(name, { connection: redisConnection });
        q.on('error', (err) => logger.warn(`Queue ${name} error: ${err.message}`));
        queues[name] = q;
      }
      return queues[name].add(jobName, data, opts);
    },
    async getJob(jobId) {
      if (config.env === 'test' || !getRedis() || !queues[name]) return null;
      return queues[name].getJob(jobId);
    },
    async close() {
      if (queues[name]) {
        await queues[name].close();
        delete queues[name];
      }
    },
  };
}

const holdExpirationQueue = createSafeQueue('hold-expiration');
const bookingReminderQueue = createSafeQueue('booking-reminder');
const cycleCompletionQueue = createSafeQueue('cycle-completion');
const cleanupQueue = createSafeQueue('cleanup');
const notificationQueue = createSafeQueue('notifications');
const faultEvaluationQueue = createSafeQueue('fault-evaluation');

function initQueues() {
  if (!getRedis()) {
    logger.warn('Redis unavailable; BullMQ queues running in fallback mode');
    return;
  }
  const names = ['hold-expiration', 'booking-reminder', 'cycle-completion', 'cleanup', 'notifications', 'fault-evaluation'];
  for (const name of names) {
    if (!queues[name]) {
      const q = new Queue(name, { connection: redisConnection });
      q.on('error', (err) => logger.warn(`Queue ${name} error: ${err.message}`));
      queues[name] = q;
    }
  }
  logger.info('BullMQ queues initialized');
}

module.exports = {
  holdExpirationQueue,
  bookingReminderQueue,
  cycleCompletionQueue,
  cleanupQueue,
  notificationQueue,
  faultEvaluationQueue,
  initQueues,
};
