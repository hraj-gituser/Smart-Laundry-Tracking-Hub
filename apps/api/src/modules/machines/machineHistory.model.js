/**
 * @module MachineHistory Model
 * @description Mongoose model for tracking machine status change history.
 * Creates an audit trail of every status transition for each machine.
 */

'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/**
 * @typedef {Object} MachineHistory
 * @property {mongoose.Types.ObjectId} machineId - Reference to the machine
 * @property {mongoose.Types.ObjectId} [societyId] - Reference to the society for quick filtering
 * @property {string} [previousStatus] - The status before the change (null for initial creation)
 * @property {string} newStatus - The status after the change
 * @property {mongoose.Types.ObjectId} [changedBy] - The user who triggered the change
 * @property {string} [reason] - Human-readable reason for the status change
 * @property {Date} timestamp - When the change occurred
 */
const machineHistorySchema = new Schema(
  {
    machineId: {
      type: Schema.Types.ObjectId,
      ref: 'Machine',
      required: [true, 'Machine ID is required'],
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
    },
    previousStatus: {
      type: String,
    },
    newStatus: {
      type: String,
      required: [true, 'New status is required'],
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reason: {
      type: String,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

machineHistorySchema.index({ machineId: 1, timestamp: -1 });
machineHistorySchema.index({ societyId: 1, timestamp: -1 });

const MachineHistory = mongoose.model('MachineHistory', machineHistorySchema);

module.exports = MachineHistory;
