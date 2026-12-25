/**
 * @file Socket.IO Server Setup
 * @description Real-time communication with JWT auth, society rooms, and event broadcasting
 */

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config');
const logger = require('../utils/logger');
const { SOCKET_EVENTS } = require('@smart-laundry/shared');

let io = null;

function initializeSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: config.cors.origin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
    if (!token) {
      return next(new Error('Authentication required'));
    }
    try {
      const decoded = jwt.verify(token, config.jwt.accessSecret);
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    const societyId = socket.user.societyId;

    logger.info(`Socket connected: user=${userId} socket=${socket.id}`);

    // Join personal room
    socket.join(`user:${userId}`);

    // Join society room if user belongs to one
    if (societyId) {
      socket.join(`society:${societyId}`);
      logger.debug(`User ${userId} joined society room: ${societyId}`);
    }

    // Handle explicit society join request
    socket.on(SOCKET_EVENTS.JOIN_SOCIETY, (data) => {
      // Only allow joining own society
      if (data.societyId && data.societyId === societyId) {
        socket.join(`society:${data.societyId}`);
      }
    });

    // Handle society leave
    socket.on(SOCKET_EVENTS.LEAVE_SOCIETY, (data) => {
      if (data.societyId) {
        socket.leave(`society:${data.societyId}`);
      }
    });

    // Handle sync request (after reconnection)
    socket.on(SOCKET_EVENTS.SYNC_REQUEST, () => {
      // Send current server time for client sync
      socket.emit(SOCKET_EVENTS.SERVER_TIME, { serverTime: new Date().toISOString() });
    });

    // Server time sync
    socket.on(SOCKET_EVENTS.SERVER_TIME, () => {
      socket.emit(SOCKET_EVENTS.SERVER_TIME, { serverTime: new Date().toISOString() });
    });

    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: user=${userId} reason=${reason}`);
    });

    socket.on('error', (err) => {
      logger.error(`Socket error: user=${userId} error=${err.message}`);
    });

    // Send initial server time
    socket.emit(SOCKET_EVENTS.SERVER_TIME, { serverTime: new Date().toISOString() });
  });

  logger.info('Socket.IO initialized');
  return io;
}

function getIO() {
  return io;
}

module.exports = { initializeSocket, getIO };
