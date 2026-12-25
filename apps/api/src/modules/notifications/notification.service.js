/**
 * @file Notification Service
 */

const Notification = require('./notification.model');
const { getIO } = require('../../sockets');
const { SOCKET_EVENTS } = require('@smart-laundry/shared');
const logger = require('../../utils/logger');

async function createNotification(userId, societyId, type, title, message, data = {}) {
  try {
    const notification = await Notification.create({
      userId,
      societyId,
      type,
      title,
      message,
      data,
    });

    // Emit via socket
    try {
      const io = getIO();
      if (io) {
        io.to(`user:${userId}`).emit(SOCKET_EVENTS.NOTIFICATION_NEW, {
          _id: notification._id,
          type,
          title,
          message,
          data,
          createdAt: notification.createdAt,
        });
      }
    } catch (e) {
      logger.debug(`Notification socket emit failed: ${e.message}`);
    }

    return notification;
  } catch (error) {
    logger.error(`Failed to create notification: ${error.message}`);
    return null;
  }
}

async function getUnreadCount(userId) {
  return Notification.countDocuments({ userId, isRead: false });
}

module.exports = { createNotification, getUnreadCount };
