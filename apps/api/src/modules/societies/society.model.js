/**
 * @module Society Model
 * @description Mongoose model for housing societies / residential complexes.
 * Stores society details, operating hours, and facility information.
 */

'use strict';

const mongoose = require('mongoose');
const { BOOKING_CONSTANTS } = require('@smart-laundry/shared');

const { Schema } = mongoose;

/**
 * @typedef {Object} Facility
 * @property {string} name - Name of the facility (e.g. "Ground Floor Laundry")
 * @property {string} floor - Floor where the facility is located
 * @property {string} description - Description of the facility
 */
const facilitySchema = new Schema(
  {
    name: { type: String },
    floor: { type: String },
    description: { type: String },
  },
  { _id: false }
);

/**
 * @typedef {Object} Society
 * @property {string} name - Name of the society
 * @property {string} address - Full street address
 * @property {string} [city] - City
 * @property {string} [state] - State / province
 * @property {string} [zipCode] - Postal / ZIP code
 * @property {string} [contactEmail] - Primary contact email
 * @property {string} [contactPhone] - Primary contact phone
 * @property {number} maxAdvanceBookingDays - How many days in advance bookings are allowed
 * @property {boolean} isActive - Whether the society is active
 * @property {Facility[]} facilities - List of laundry facilities
 */
const societySchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Society name is required'],
      trim: true,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
    },
    city: {
      type: String,
    },
    state: {
      type: String,
    },
    zipCode: {
      type: String,
    },
    contactEmail: {
      type: String,
      lowercase: true,
    },
    contactPhone: {
      type: String,
    },
    maxAdvanceBookingDays: {
      type: Number,
      default: BOOKING_CONSTANTS.MAX_ADVANCE_BOOKING_DAYS,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    facilities: [facilitySchema],
  },
  {
    timestamps: true,
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

societySchema.index({ name: 1 });

const Society = mongoose.model('Society', societySchema);

module.exports = Society;
