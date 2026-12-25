/**
 * @module Notification Model
 * @description Mongoose model for in-app user notifications.
 * Supports typed notifications with read/unread tracking.
 */

'use strict';

const mongoose = require('mongoose');
const { NOTIFICATION_TYPE } = require('@smart-laundry/shared');

const { Schema } = mongoose;

/**
 * @typedef {Object} Notification
 * @property {mongoose.Types.ObjectId} userId - The user this notification is for
 * @property {mongoose.Types.ObjectId} [societyId] - The society context (for filtering)
 * @property {string} type - Notification type from NOTIFICATION_TYPE enum
 * @property {string} title - Short notification title
 * @property {string} message - Full notification message body
 * @property {Object} data - Arbitrary payload data (e.g. bookingId, machineId)
 * @property {boolean} isRead - Whether the notification has been read
 * @property {Date} [readAt] - When the notification was marked as read
 */
const notificationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
    },
    type: {
      type: String,
      enum: {
        values: Object.values(NOTIFICATION_TYPE),
        message: 'Notification type `{VALUE}` is not valid',
      },
      required: [true, 'Notification type is required'],
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
    },
    data: {
      type: Schema.Types.Mixed,
      default: {},
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

/**
 * Compound index optimized for the most common query pattern:
 * "Get unread notifications for a user, sorted by newest first"
 */
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
