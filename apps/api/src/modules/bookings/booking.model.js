/**
 * @module Booking Model
 * @description Mongoose model for laundry machine bookings.
 * This is the CRITICAL model that enforces slot uniqueness via a partial
 * unique compound index on (machineId, slotDate, slotIndex) for active bookings.
 */

'use strict';

const mongoose = require('mongoose');
const { BOOKING_STATUS } = require('@smart-laundry/shared');

const { Schema } = mongoose;

/**
 * Active booking statuses used in the partial filter expression.
 * Only bookings in these statuses are subject to the uniqueness constraint.
 * @type {string[]}
 */
const ACTIVE_STATUSES = [
  BOOKING_STATUS.HOLD,
  BOOKING_STATUS.CONFIRMED,
  BOOKING_STATUS.IN_PROGRESS,
];

/**
 * @typedef {Object} Booking
 * @property {mongoose.Types.ObjectId} userId - The user who made the booking
 * @property {mongoose.Types.ObjectId} machineId - The machine being booked
 * @property {mongoose.Types.ObjectId} societyId - The society the machine belongs to
 * @property {Date} slotDate - The calendar date of the slot (date only, no time)
 * @property {number} slotIndex - The index of the time slot within the day
 * @property {Date} slotStart - Exact start datetime of the slot
 * @property {Date} slotEnd - Exact end datetime of the slot
 * @property {string} status - Current booking status from BOOKING_STATUS enum
 * @property {Date} [holdExpiresAt] - When the HOLD status expires (auto-release)
 * @property {Date} [confirmedAt] - When the booking was confirmed
 * @property {Date} [startedAt] - When the machine cycle actually started
 * @property {Date} [completedAt] - When the cycle completed
 * @property {Date} [cancelledAt] - When the booking was cancelled
 * @property {string} [cancelReason] - Reason for cancellation
 * @property {string} [idempotencyKey] - Client-supplied key for idempotent booking creation
 */
const bookingSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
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
    slotDate: {
      type: Date,
      required: [true, 'Slot date is required'],
    },
    slotIndex: {
      type: Number,
      required: [true, 'Slot index is required'],
    },
    slotStart: {
      type: Date,
      required: [true, 'Slot start time is required'],
    },
    slotEnd: {
      type: Date,
      required: [true, 'Slot end time is required'],
    },
    status: {
      type: String,
      enum: {
        values: Object.values(BOOKING_STATUS),
        message: 'Status `{VALUE}` is not a valid booking status',
      },
      default: BOOKING_STATUS.HOLD,
    },
    holdExpiresAt: {
      type: Date,
    },
    confirmedAt: {
      type: Date,
    },
    startedAt: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    cancelledAt: {
      type: Date,
    },
    cancelReason: {
      type: String,
    },
    idempotencyKey: {
      type: String,
      sparse: true,
      unique: true,
    },
  },
  {
    timestamps: true,
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

/**
 * CRITICAL: Partial unique index that prevents double-booking.
 * Only active bookings (HOLD, CONFIRMED, IN_PROGRESS) are constrained.
 * Cancelled, completed, or expired bookings do NOT block future bookings
 * for the same slot.
 */
bookingSchema.index(
  { machineId: 1, slotDate: 1, slotIndex: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_STATUSES },
    },
  }
);

bookingSchema.index({ userId: 1, status: 1 });
bookingSchema.index({ status: 1, holdExpiresAt: 1 });

const Booking = mongoose.model('Booking', bookingSchema);

module.exports = Booking;
