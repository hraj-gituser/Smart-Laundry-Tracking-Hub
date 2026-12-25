/**
 * @module Machine Model
 * @description Mongoose model for laundry machines (washers, dryers, combos).
 * Tracks machine status, current cycle, and availability.
 */

'use strict';

const mongoose = require('mongoose');
const {
  MACHINE_STATUS,
  MACHINE_TYPE,
} = require('@smart-laundry/shared');

const { Schema } = mongoose;

/**
 * @typedef {Object} Machine
 * @property {string} machineId - Unique human-readable machine identifier (e.g. "W-001")
 * @property {mongoose.Types.ObjectId} societyId - Reference to the society this machine belongs to
 * @property {string} [facilityName] - Name of the facility where the machine is located
 * @property {string} machineName - Display name for the machine
 * @property {string} machineType - Type of machine from MACHINE_TYPE enum
 * @property {number} capacity - Machine capacity in kilograms
 * @property {string} status - Current machine status from MACHINE_STATUS enum
 * @property {mongoose.Types.ObjectId} [currentCycleBookingId] - Booking currently using this machine
 * @property {Date} [cycleStartTime] - When the current cycle started
 * @property {Date} [expectedCompletionTime] - When the current cycle is expected to finish
 * @property {boolean} isAvailable - Computed availability based on status
 * @property {string} [maintenanceStatus] - Current maintenance status if applicable
 * @property {Date} lastStatusUpdate - When the status was last changed
 * @property {Object} metadata - Arbitrary metadata for extensibility
 */
const machineSchema = new Schema(
  {
    machineId: {
      type: String,
      required: [true, 'Machine ID is required'],
      unique: true,
      trim: true,
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
      required: [true, 'Society ID is required'],
    },
    facilityName: {
      type: String,
    },
    machineName: {
      type: String,
      required: [true, 'Machine name is required'],
    },
    machineType: {
      type: String,
      enum: {
        values: Object.values(MACHINE_TYPE),
        message: 'Machine type `{VALUE}` is not valid',
      },
      default: MACHINE_TYPE.WASHER_DRYER,
    },
    capacity: {
      type: Number,
      default: 7,
    },
    status: {
      type: String,
      enum: {
        values: Object.values(MACHINE_STATUS),
        message: 'Status `{VALUE}` is not valid',
      },
      default: MACHINE_STATUS.AVAILABLE,
    },
    currentCycleBookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
    },
    cycleStartTime: {
      type: Date,
    },
    expectedCompletionTime: {
      type: Date,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    maintenanceStatus: {
      type: String,
    },
    lastStatusUpdate: {
      type: Date,
      default: Date.now,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

machineSchema.index({ societyId: 1, status: 1 });

/* ─── Pre-save Hook ────────────────────────────────────────────────────────── */

/**
 * Pre-save middleware that:
 * 1. Updates lastStatusUpdate whenever the status field changes.
 * 2. Sets isAvailable to true only when the machine status is AVAILABLE.
 */
machineSchema.pre('save', function preSaveStatusUpdate(next) {
  try {
    if (this.isModified('status')) {
      this.lastStatusUpdate = new Date();
      this.isAvailable = this.status === MACHINE_STATUS.AVAILABLE;
    }
    return next();
  } catch (err) {
    return next(err);
  }
});

const Machine = mongoose.model('Machine', machineSchema);

module.exports = Machine;
