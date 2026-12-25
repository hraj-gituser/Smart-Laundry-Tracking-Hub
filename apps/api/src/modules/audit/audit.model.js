/**
 * @module Audit Model
 * @description Mongoose model for audit log entries.
 * Records user actions across the system for security and compliance tracking.
 */

'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/**
 * @typedef {Object} Audit
 * @property {mongoose.Types.ObjectId} [userId] - The user who performed the action (null for system actions)
 * @property {mongoose.Types.ObjectId} [societyId] - The society context of the action
 * @property {string} action - The action performed (e.g. "CREATE", "UPDATE", "DELETE", "LOGIN")
 * @property {string} resource - The resource type affected (e.g. "Booking", "Machine", "User")
 * @property {string} [resourceId] - The specific resource ID that was affected
 * @property {Object} details - Additional details about the action (before/after values, etc.)
 * @property {string} [ipAddress] - IP address of the client
 * @property {string} [userAgent] - User-Agent header from the client request
 * @property {Date} timestamp - When the action occurred
 */
const auditSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
    },
    action: {
      type: String,
      required: [true, 'Action is required'],
    },
    resource: {
      type: String,
      required: [true, 'Resource is required'],
    },
    resourceId: {
      type: String,
    },
    details: {
      type: Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
    },
    userAgent: {
      type: String,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

auditSchema.index({ userId: 1, timestamp: -1 });
auditSchema.index({ societyId: 1, timestamp: -1 });

const Audit = mongoose.model('Audit', auditSchema);

module.exports = Audit;
