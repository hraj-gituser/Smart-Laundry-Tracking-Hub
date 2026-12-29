/**
 * @file Notification Controller
 */

const Notification = require('./notification.model');
const { successResponse } = require('@smart-laundry/shared');
const { parsePagination, paginationMeta } = require('../../utils/helpers');
const { ForbiddenError, NotFoundError } = require('../../utils/errors');
const { getIO } = require('../../sockets');

async function getNotifications(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { userId: req.user.id };
    if (req.query.unread === 'true') filter.isRead = false;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ userId: req.user.id, isRead: false }),
    ]);

    res.json(successResponse(notifications, 'Notifications retrieved', {
      ...paginationMeta(total, page, limit),
      unreadCount,
    }));
  } catch (error) {
    next(error);
  }
}

async function markAsRead(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.json(successResponse(notification, 'Notification marked as read'));
  } catch (error) {
    next(error);
  }
}

async function markAllAsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { userId: req.user.id, isRead: false },
      { isRead: true, readAt: new Date() }
    );
    res.json(successResponse(null, 'All notifications marked as read'));
  } catch (error) {
    next(error);
  }
}

async function resolveComplaint(req, res, next) {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      throw new NotFoundError('Notification not found');
    }

    if (req.user.role === 'admin') {
      if (
        !notification.societyId ||
        !req.user.societyId ||
        notification.societyId.toString() !== req.user.societyId.toString()
      ) {
        throw new ForbiddenError('Access denied for this hostel complaint');
      }
    }

    const now = new Date();
    const complaintId = notification.data?.complaintId;
    const matchFilter = complaintId ? { 'data.complaintId': complaintId } : { _id: notification._id };

    const affected = await Notification.find(matchFilter).select('userId');
    await Notification.updateMany(matchFilter, {
      $set: {
        isRead: true,
        readAt: now,
        'data.status': 'SOLVED',
        'data.solvedBy': req.user.id,
        'data.solvedByRole': req.user.role,
        'data.solvedAt': now,
      },
    });

    const updated = await Notification.findById(notification._id);

    try {
      const io = getIO();
      if (io) {
        const userIds = Array.from(new Set(affected.map((n) => n.userId.toString())));
        userIds.forEach((uid) => {
          io.to(`user:${uid}`).emit('notification:updated', {
            complaintId,
            notificationId: notification._id,
            status: 'SOLVED',
          });
        });
      }
    } catch (_e) { /* ignore socket errors */ }

    res.json(successResponse(updated, 'Complaint marked as solved'));
  } catch (error) {
    next(error);
  }
}

module.exports = { getNotifications, markAsRead, markAllAsRead, resolveComplaint };
