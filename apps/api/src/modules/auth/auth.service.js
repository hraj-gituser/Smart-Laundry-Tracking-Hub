/**
 * @file Auth Service
 * @description Business logic for authentication: JWT generation, refresh token
 * rotation/revocation, and password reset token management.
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../../config');
const logger = require('../../utils/logger');
const { AuthError, NotFoundError } = require('../../utils/errors');
const User = require('../users/user.model');

/**
 * Hash a token using SHA-256
 * @param {string} token - The plain text token
 * @returns {string} The hashed token
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate an access token for a user
 * @param {Object} user - The user document
 * @param {string} user._id - User ID
 * @param {string} user.email - User email
 * @param {string} user.role - User role
 * @param {string} [user.societyId] - Society ID
 * @returns {string} Signed JWT access token
 */
function generateAccessToken(user) {
  const payload = {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    societyId: user.societyId ? user.societyId.toString() : null,
  };

  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiry || '15m',
  });
}

/**
 * Generate a refresh token for a user and persist its hash in the DB
 * @param {Object} user - The user document
 * @param {string} user._id - User ID
 * @returns {Promise<string>} The plain refresh token (to be sent as cookie)
 */
async function generateRefreshToken(user) {
  const payload = {
    id: user._id.toString(),
    type: 'refresh',
  };

  const refreshToken = jwt.sign(payload, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiry || '7d',
  });

  const hashedToken = hashToken(refreshToken);

  await User.findByIdAndUpdate(user._id, {
    $push: {
      refreshTokens: {
        token: hashedToken,
        createdAt: new Date(),
      },
    },
  });

  logger.debug(`Refresh token generated for user ${user._id}`);
  return refreshToken;
}

/**
 * Rotate a refresh token: verify the old one, remove it, and issue a new one
 * @param {string} userId - The user ID
 * @param {string} oldToken - The old plain refresh token
 * @returns {Promise<{accessToken: string, refreshToken: string}>} New token pair
 * @throws {AuthError} If token is invalid or user not found
 */
async function rotateRefreshToken(userId, oldToken) {
  let decoded;
  try {
    decoded = jwt.verify(oldToken, config.jwt.refreshSecret);
  } catch (err) {
    logger.warn(`Invalid refresh token for user ${userId}: ${err.message}`);
    throw new AuthError('Invalid or expired refresh token');
  }

  if (decoded.type !== 'refresh') {
    throw new AuthError('Invalid token type');
  }

  const hashedOld = hashToken(oldToken);

  const user = await User.findOneAndUpdate(
    {
      _id: userId,
      'refreshTokens.token': hashedOld,
    },
    {
      $pull: { refreshTokens: { token: hashedOld } },
    },
    { new: true }
  );

  if (!user) {
    // Possible token reuse detected — revoke all tokens for safety
    await User.findByIdAndUpdate(userId, { $set: { refreshTokens: [] } });
    logger.warn(`Refresh token reuse detected for user ${userId}. All tokens revoked.`);
    throw new AuthError('Refresh token reuse detected. All sessions revoked.');
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = await generateRefreshToken(user);

  return { accessToken, refreshToken };
}

/**
 * Revoke a specific refresh token
 * @param {string} userId - The user ID
 * @param {string} token - The plain refresh token to revoke
 * @returns {Promise<void>}
 */
async function revokeRefreshToken(userId, token) {
  const hashedToken = hashToken(token);

  await User.findByIdAndUpdate(userId, {
    $pull: { refreshTokens: { token: hashedToken } },
  });

  logger.debug(`Refresh token revoked for user ${userId}`);
}

/**
 * Revoke all refresh tokens for a user (logout from all devices)
 * @param {string} userId - The user ID
 * @returns {Promise<void>}
 */
async function revokeAllRefreshTokens(userId) {
  await User.findByIdAndUpdate(userId, {
    $set: { refreshTokens: [] },
  });

  logger.info(`All refresh tokens revoked for user ${userId}`);
}

/**
 * Generate a password reset token for a user
 * @param {string} userId - The user ID
 * @returns {Promise<string>} The plain reset token
 * @throws {NotFoundError} If user not found
 */
async function generatePasswordResetToken(userId) {
  const resetToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = hashToken(resetToken);

  const user = await User.findByIdAndUpdate(userId, {
    passwordResetToken: hashedToken,
    passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  logger.debug(`Password reset token generated for user ${userId}`);
  return resetToken;
}

/**
 * Verify a password reset token and return the associated user
 * @param {string} token - The plain reset token
 * @returns {Promise<Object>} The user document
 * @throws {AuthError} If token is invalid or expired
 */
async function verifyPasswordResetToken(token) {
  const hashedToken = hashToken(token);

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: new Date() },
  });

  if (!user) {
    throw new AuthError('Invalid or expired password reset token');
  }

  return user;
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllRefreshTokens,
  generatePasswordResetToken,
  verifyPasswordResetToken,
  hashToken,
};
