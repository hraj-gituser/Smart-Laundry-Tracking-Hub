/**
 * @file Redis Configuration
 * @description Redis client with lazy connection and graceful error handling
 */

const Redis = require('ioredis');
const config = require('./index');
const logger = require('../utils/logger');

let redis = null;

function createRedisClient() {
  const isUpstash = config.redis.host && config.redis.host.includes('upstash.io');
  const redisOptions = {
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password || undefined,
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      if (times > 3) {
        logger.error('Redis: max reconnect attempts reached');
        return null;
      }
      return Math.min(times * 200, 2000);
    },
    enableReadyCheck: true,
    connectTimeout: 5000,
  };

  if (isUpstash) {
    redisOptions.tls = {};
  }

  const client = new Redis(redisOptions);

  client.on('connect', () => logger.info('Redis client connected'));
  client.on('ready', () => logger.info('Redis client ready'));
  client.on('error', (err) => logger.error(`Redis client error: ${err.message}`));
  client.on('close', () => logger.warn('Redis connection closed'));

  return client;
}

async function connectRedis() {
  const client = createRedisClient();
  try {
    await client.connect();
    redis = client;
    logger.info('Redis initial connection established');
  } catch (err) {
    logger.error(`Redis initial connection failed: ${err.message}`);
    try {
      client.disconnect();
    } catch (_e) { /* ignore */ }
    redis = null;
    throw err;
  }
}

async function disconnectRedis() {
  if (redis) {
    try {
      await redis.quit();
      logger.info('Redis connection closed');
    } catch (err) {
      logger.warn(`Redis disconnect error: ${err.message}`);
    }
    redis = null;
  }
}

function getRedis() {
  if (redis && redis.status === 'ready') {
    return redis;
  }
  return null;
}

module.exports = { connectRedis, disconnectRedis, getRedis };
