'use strict';

const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_e) {}

const mongoose = require('mongoose');
const config = require('./index');
const logger = require('../utils/logger');

let isConnected = false;

async function connectDB() {
  if (isConnected || mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const uri = config.env === 'test' ? config.mongodb.testUri : config.mongodb.uri;

  const options = {
    maxPoolSize: 10,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 15000,
    socketTimeoutMS: 45000,
    connectTimeoutMS: 15000,
    heartbeatFrequencyMS: 10000,
    autoIndex: true,
  };

  mongoose.connection.on('connected', () => {
    isConnected = true;
    logger.info('MongoDB connected successfully');
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    logger.warn('MongoDB disconnected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { error: err.message });
  });

  try {
    const conn = await mongoose.connect(uri, options);
    isConnected = true;
    logger.info('MongoDB connection established');
    return conn;
  } catch (err) {
    const safeUri = uri ? uri.replace(/\/\/.*@/, '//<credentials>@') : 'undefined';
    logger.error('MongoDB initial connection failed', {
      error: err.message,
      uri: safeUri,
    });
    throw err;
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
    logger.info('MongoDB disconnected');
  }
}

module.exports = { connectDB, disconnectDB };
