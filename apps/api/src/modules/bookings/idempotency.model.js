/**
 * @module Idempotency Model
 * @description Mongoose model for storing idempotency keys and their cached responses.
 * Prevents duplicate side-effects when clients retry requests with the same idempotency key.
 * Records are automatically cleaned up via a TTL index on expiresAt.
 */

'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/**
 * @typedef {Object} Idempotency
 * @property {string} key - The unique idempotency key provided by the client
 * @property {mongoose.Types.ObjectId} [userId] - The user who made the original request
 * @property {Object} [response] - The cached response body from the original request
 * @property {number} [statusCode] - The HTTP status code from the original response
 * @property {Date} expiresAt - When this record should be automatically deleted
 */
const idempotencySchema = new Schema(
  {
    key: {
      type: String,
      required: [true, 'Idempotency key is required'],
      unique: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    response: {
      type: Schema.Types.Mixed,
    },
    statusCode: {
      type: Number,
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration date is required'],
    },
  },
  {
    timestamps: true,
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */



/**
 * TTL index that automatically removes documents once expiresAt has passed.
 * expireAfterSeconds: 0 means MongoDB deletes the document as soon as the
 * expiresAt timestamp is reached.
 */
idempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Idempotency = mongoose.model('Idempotency', idempotencySchema);

module.exports = Idempotency;
