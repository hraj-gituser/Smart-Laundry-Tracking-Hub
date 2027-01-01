/**
 * @file Socket.IO Server Setup
 * @description Real-time communication with JWT auth, society rooms, and event broadcasting
 */

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config');
const logger = require('../utils/logger');
const { SOCKET_EVENTS } = require('@smart-laundry/shared');
const User = require('../modules/users/user.model');
const Session = require('../modules/auth/session.model');
const tokenBlocklist = require('../modules/auth/tokenBlocklist.service');

let io = null;
let expirySweepInterval = null;

function initializeSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: config.cors.origin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication & blocklist verification middleware
  io.use(async (socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace('Bearer ', '');
    if (!token) {
      return next(new Error('Authentication required'));
    }
    try {
      const decoded = jwt.verify(token, config.jwt.accessSecret);
      const userId = decoded.sub || decoded.id || decoded.userId;
      if (!userId) {
        return next(new Error('Invalid token payload'));
      }

      const user = await User.findById(userId).select('isActive status tokensRevokedBefore societyId');
      if (!user || user.isActive === false || user.status === 'blocked') {
        return next(new Error('Account disabled or not found'));
      }

      const revokeStatus = await tokenBlocklist.isTokenRevoked(decoded, token, user);
      if (revokeStatus.revoked) {
        return next(new Error(revokeStatus.reason || 'Token revoked'));
      }

      if (decoded.sessionId) {
        const activeSession = await Session.exists({
          _id: decoded.sessionId,
          user: user._id,
          revoked: false,
        });
        if (!activeSession) {
          return next(new Error('Session revoked'));
        }
      }

      const role = decoded.role || user.role;
      socket.user = decoded;
      socket.userId = userId.toString();
      socket.sessionId = decoded.sessionId || null;
      socket.jti = decoded.jti || null;
      socket.data.userId = userId.toString();
      socket.data.societyId = decoded.societyId || (user.societyId ? user.societyId.toString() : null);
      socket.data.role = role;
      socket.data.tokenExp = decoded.exp || null;
      next();
    } catch (_err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId || socket.userId || socket.user?.id || socket.user?.sub;
    const societyId = socket.data.societyId || socket.user?.societyId;
    const role = socket.data.role || socket.user?.role;

    logger.info(`Socket connected: user=${userId} socket=${socket.id}`);

    // Join personal room
    socket.join(`user:${userId}`);

    // Server-enforced Super Admin room (strictly isolated from other roles)
    if (role === 'super_admin') {
      socket.join('role:super_admin');
    }

    // Join society room if user belongs to one
    if (societyId) {
      socket.join(`society:${societyId}`);
      logger.debug(`User ${userId} joined society room: ${societyId}`);
    }

    // Mid-session JWT renewal without dropping long-lived sockets
    socket.on('auth:refresh', async (payload) => {
      try {
        const nextToken = payload?.token;
        if (!nextToken) return;
        const refreshed = jwt.verify(nextToken, config.jwt.accessSecret);
        const refreshedUid = (refreshed.sub || refreshed.id || refreshed.userId || '').toString();
        if (refreshedUid !== socket.data.userId) return;
        socket.data.tokenExp = refreshed.exp || null;
        socket.jti = refreshed.jti || socket.jti;
      } catch (_err) {
        socket.emit('auth:force_logout', { reason: 'Session expired. Please sign in again.' });
        socket.disconnect(true);
      }
    });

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

  if (expirySweepInterval) clearInterval(expirySweepInterval);
  expirySweepInterval = setInterval(async () => {
    if (!io) return;
    const nowSec = Math.floor(Date.now() / 1000);
    const sockets = await io.fetchSockets().catch(() => []);
    for (const sock of sockets) {
      if (sock.data?.tokenExp && nowSec >= sock.data.tokenExp + 30) {
        sock.emit('auth:force_logout', { reason: 'Access token expired without refresh' });
        sock.disconnect(true);
      }
    }
  }, 60000);
  expirySweepInterval.unref();

  logger.info('Socket.IO initialized');
  return io;
}

function getIO() {
  return io;
}

/**
 * Forcefully disconnect active WebSocket connection(s) for a user when they log out
 * or revoke all sessions (prevents lingering socket access on compromised sessions).
 *
 * @param {string} userId - Target user ID
 * @param {Object} [options]
 * @param {string|null} [options.sessionId] - If set, only disconnect sockets bound to this session
 * @param {string} [options.reason] - Disconnect reason sent to the client
 * @returns {Promise<number>} Number of disconnected sockets
 */
async function disconnectUserSockets(userId, { sessionId = null, reason = 'Session logged out' } = {}) {
  if (!io || !userId) return 0;

  try {
    const sockets = await io.in(`user:${userId.toString()}`).fetchSockets();
    let count = 0;

    for (const sock of sockets) {
      if (!sessionId || sock.sessionId === sessionId || !sock.sessionId) {
        // Leave all society/data rooms immediately so no further broadcasts leak
        for (const room of sock.rooms) {
          if (room !== sock.id) {
            sock.leave(room);
          }
        }
        sock.emit('auth:force_logout', { reason });
        // Allow the WebSocket frame to flush over TLS/reverse-proxy before closing transport
        setTimeout(() => {
          try {
            sock.disconnect(true);
          } catch (_e) { /* already disconnected */ }
        }, 150);
        count++;
      }
    }

    if (count > 0) {
      logger.info(`Disconnected ${count} WebSocket(s) for user=${userId} (${reason})`);
    }
    return count;
  } catch (err) {
    logger.warn(`Failed to disconnect sockets for user=${userId}: ${err.message}`);
    return 0;
  }
}

module.exports = { initializeSocket, getIO, disconnectUserSockets };
