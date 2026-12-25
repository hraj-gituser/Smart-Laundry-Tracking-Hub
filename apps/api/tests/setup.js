/**
 * @file Test Setup
 * @description In-memory MongoDB + Redis mock for automated standalone testing
 */

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const RedisMock = require('ioredis-mock');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-1234567890';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-1234567890';

let mongoServer;
let isConnected = false;

// Mock Redis singleton in tests
const redisMock = new RedisMock();
const redisConfig = require('../src/config/redis');
redisConfig.getRedis = () => redisMock;

async function setupTestDB() {
  if (!isConnected) {
    try {
      mongoServer = await MongoMemoryServer.create();
      const uri = mongoServer.getUri();
      process.env.MONGODB_URI = uri;
      process.env.MONGODB_TEST_URI = uri;

      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
      });

      isConnected = true;
    } catch (err) {
      console.error('Test Mongo initialization error:', err);
      throw err;
    }
  }
}

async function clearTestDB() {
  if (mongoose.connection.readyState === 1) {
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
  }
  if (redisMock) {
    await redisMock.flushall();
  }
}

async function teardownTestDB() {
  if (isConnected) {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
    isConnected = false;
  }
}

module.exports = { setupTestDB, clearTestDB, teardownTestDB };
