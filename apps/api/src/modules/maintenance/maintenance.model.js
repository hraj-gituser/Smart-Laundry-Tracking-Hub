/**
 * @module Maintenance Model
 * @description Mongoose model for machine maintenance requests and records.
 * Tracks scheduling, priority, assignment, and resolution of maintenance tasks.
 */

'use strict';

const mongoose = require('mongoose');
const {
  MAINTENANCE_STATUS,
  MAINTENANCE_PRIORITY,
} = require('@smart-laundry/shared');

const { Schema } = mongoose;

/**
 * @typedef {Object} Maintenance
 * @property {mongoose.Types.ObjectId} machineId - The machine requiring maintenance
 * @property {mongoose.Types.ObjectId} societyId - The society the machine belongs to
 * @property {string} title - Short title describing the maintenance task
 * @property {string} [description] - Detailed description of the issue or work required
 * @property {string} priority - Priority level from MAINTENANCE_PRIORITY enum
 * @property {string} status - Current status from MAINTENANCE_STATUS enum
 * @property {Date} [scheduledStart] - Planned start date/time
 * @property {Date} [scheduledEnd] - Planned end date/time
 * @property {mongoose.Types.ObjectId} [assignedTo] - Technician assigned to the task
 * @property {mongoose.Types.ObjectId} [reportedBy] - User who reported the issue
 * @property {string} [resolution] - Description of how the issue was resolved
 * @property {Date} [completedAt] - When the maintenance was actually completed
 */
const maintenanceSchema = new Schema(
  {
    machineId: {
      type: Schema.Types.ObjectId,
      ref: 'Machine',
      required: [true, 'Machine ID is required'],
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
      required: [true, 'Society ID is required'],
    },
    title: {
      type: String,
      required: [true, 'Maintenance title is required'],
    },
    description: {
      type: String,
    },
    priority: {
      type: String,
      enum: {
        values: Object.values(MAINTENANCE_PRIORITY),
        message: 'Priority `{VALUE}` is not valid',
      },
      default: MAINTENANCE_PRIORITY.MEDIUM,
    },
    status: {
      type: String,
      enum: {
        values: Object.values(MAINTENANCE_STATUS),
        message: 'Status `{VALUE}` is not valid',
      },
      default: MAINTENANCE_STATUS.SCHEDULED,
    },
    scheduledStart: {
      type: Date,
    },
    scheduledEnd: {
      type: Date,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reportedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    resolution: {
      type: String,
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

maintenanceSchema.index({ machineId: 1, status: 1 });
maintenanceSchema.index({ machineId: 1, status: 1, createdAt: -1 });
maintenanceSchema.index({ societyId: 1, createdAt: -1 });
maintenanceSchema.index({ societyId: 1 });

const Maintenance = mongoose.model('Maintenance', maintenanceSchema);

module.exports = Maintenance;
