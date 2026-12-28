/**
 * @module User Model
 * @description Mongoose model for application users (residents, admins, technicians).
 * Includes password hashing, comparison, and secure JSON serialization.
 */

'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('@smart-laundry/shared');

const { Schema } = mongoose;

const SALT_ROUNDS = 10;

/**
 * @typedef {Object} RefreshToken
 * @property {string} token - The refresh token string
 * @property {Date} createdAt - When the token was created
 * @property {Date} expiresAt - When the token expires
 */
const refreshTokenSchema = new Schema(
  {
    token: { type: String },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date },
  },
  { _id: false }
);

/**
 * @typedef {Object} User
 * @property {string} email - Unique email address (lowercase, trimmed)
 * @property {string} password - Hashed password (excluded from queries by default)
 * @property {string} firstName - User's first name
 * @property {string} lastName - User's last name
 * @property {string} [phone] - Phone number
 * @property {string} role - User role from ROLES enum
 * @property {mongoose.Types.ObjectId} [societyId] - Reference to the user's society
 * @property {string} [unit] - Unit identifier within the society
 * @property {string} [room] - Room identifier within the unit
 * @property {boolean} isActive - Whether the user account is active
 * @property {RefreshToken[]} refreshTokens - Array of active refresh tokens
 * @property {Date} [lastLogin] - Timestamp of last login
 * @property {string} [passwordResetToken] - Token for password reset flow
 * @property {Date} [passwordResetExpires] - Expiry for password reset token
 */
const userSchema = new Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    role: {
      type: String,
      enum: {
        values: Object.values(ROLES),
        message: 'Role `{VALUE}` is not a valid role',
      },
      default: ROLES.RESIDENT,
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
    },
    unit: {
      type: String,
      trim: true,
    },
    room: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    refreshTokens: [refreshTokenSchema],
    tokensRevokedBefore: {
      type: Date,
      default: null,
    },
    lastLogin: {
      type: Date,
    },
    passwordResetToken: {
      type: String,
    },
    passwordResetExpires: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      /**
       * Transform function to remove sensitive fields from JSON output.
       * @param {Object} _doc - The mongoose document
       * @param {Object} ret - The plain object representation
       * @returns {Object} Sanitized object without password, refreshTokens, __v
       */
      transform(_doc, ret) {
        delete ret.password;
        delete ret.refreshTokens;
        delete ret.__v;
        return ret;
      },
    },
  }
);

/* ─── Indexes ──────────────────────────────────────────────────────────────── */

userSchema.index({ societyId: 1, role: 1 });

/* ─── Pre-save Hook ────────────────────────────────────────────────────────── */

/**
 * Pre-save middleware that hashes the password before persisting if it was modified.
 * Uses bcryptjs with 10 salt rounds.
 */
userSchema.pre('save', async function preSaveHashPassword(next) {
  try {
    if (!this.isModified('password')) {
      return next();
    }
    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    this.password = await bcrypt.hash(this.password, salt);
    return next();
  } catch (err) {
    return next(err);
  }
});

/* ─── Instance Methods ─────────────────────────────────────────────────────── */

/**
 * Compare a candidate password against the stored hashed password.
 * @param {string} candidatePassword - The plaintext password to compare
 * @returns {Promise<boolean>} True if the password matches, false otherwise
 */
userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  const isMatch = await bcrypt.compare(candidatePassword, this.password);
  return isMatch;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
