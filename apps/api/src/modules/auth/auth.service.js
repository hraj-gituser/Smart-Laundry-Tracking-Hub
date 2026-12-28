/**
 * @file Auth Service
 * @description Business logic for authentication: JWT generation with `jti` + `sessionId`,
 * MongoDB Session tracking, refresh token rotation/revocation, Redis blocklist, and password reset.
 */

'use strict';

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../../config');
const logger = require('../../utils/logger');
const { AuthError, NotFoundError } = require('../../utils/errors');
const User = require('../users/user.model');
const Session = require('./session.model');
const tokenBlocklist = require('./tokenBlocklist.service');

/**
 * Hash a token using SHA-256
 * @param {string} token - The plain text token
 * @returns {string} The hashed token
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getRefreshExpiresAt() {
  const seconds = tokenBlocklist.parseDurationSeconds(
    config.jwt.refreshExpiry || '7d',
    7 * 24 * 60 * 60
  );
  return new Date(Date.now() + seconds * 1000);
}

/**
 * Generate an access token for a user, including a unique `jti` and optional `sessionId`
 * so individual tokens and sessions can be blacklisted in Redis on logout.
 * @param {Object} user - The user document
 * @param {string|null} [sessionId] - Associated Session document ID
 * @returns {string} Signed JWT access token
 */
function generateAccessToken(user, sessionId = null) {
  const nowMs = Date.now();
  const revokedBeforeMs = user.tokensRevokedBefore
    ? new Date(user.tokensRevokedBefore).getTime()
    : 0;
  const iatMs = Math.max(nowMs, revokedBeforeMs + 1);

  const payload = {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    societyId: user.societyId ? user.societyId.toString() : null,
    jti: crypto.randomUUID(),
    iatMs,
    ...(sessionId ? { sessionId: sessionId.toString() } : {}),
  };

  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiry || '15m',
  });
}

/**
 * Generate a refresh token, create a Session record, and persist its hash
 * @param {Object} user - The user document
 * @param {Object} [meta] - Optional request metadata ({ ip, userAgent })
 * @returns {Promise<string>} The plain refresh token (to be sent as HttpOnly cookie)
 */
async function generateRefreshToken(user, meta = {}) {
  const { refreshToken } = await createSessionAndTokens(user, meta);
  return refreshToken;
}

/**
 * Create a new device Session and issue paired access + refresh tokens
 * @param {Object} user - The user document
 * @param {Object} [meta] - Optional { ip, userAgent }
 * @returns {Promise<{ accessToken: string, refreshToken: string, session: Object }>}
 */
async function createSessionAndTokens(user, meta = {}) {
  const refreshToken = jwt.sign(
    {
      id: user._id.toString(),
      type: 'refresh',
      jti: crypto.randomUUID(),
    },
    config.jwt.refreshSecret,
    {
      expiresIn: config.jwt.refreshExpiry || '7d',
    }
  );

  const hashedToken = hashToken(refreshToken);
  const expiresAt = getRefreshExpiresAt();

  const session = await Session.create({
    user: user._id,
    refreshTokenHash: hashedToken,
    ip: meta.ip || null,
    userAgent: meta.userAgent || null,
    expiresAt,
  });

  await User.findByIdAndUpdate(user._id, {
    $push: {
      refreshTokens: {
        token: hashedToken,
        createdAt: new Date(),
        expiresAt,
      },
    },
  });

  const accessToken = generateAccessToken(user, session._id);
  logger.debug(`Session ${session._id} & refresh token created for user ${user._id}`);

  return { accessToken, refreshToken, session };
}

/**
 * Rotate a refresh token: verify old one, verify active Session, rotate hash, and issue new pair.
 * If token reuse (revoked session) is detected, revoke ALL sessions and access tokens immediately.
 */
async function rotateRefreshToken(userId, oldToken, meta = {}) {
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
  const now = new Date();

  const newRefreshToken = jwt.sign(
    {
      id: userId.toString(),
      type: 'refresh',
      jti: crypto.randomUUID(),
    },
    config.jwt.refreshSecret,
    {
      expiresIn: config.jwt.refreshExpiry || '7d',
    }
  );
  const newRefreshTokenHash = hashToken(newRefreshToken);
  const newExpiresAt = getRefreshExpiresAt();

  // Atomically rotate active Session document
  const session = await Session.findOneAndUpdate(
    {
      user: userId,
      refreshTokenHash: hashedOld,
      revoked: false,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        refreshTokenHash: newRefreshTokenHash,
        expiresAt: newExpiresAt,
        lastUsedAt: now,
        ...(meta.ip ? { ip: meta.ip } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
    },
    { new: true }
  );

  let user;
  if (session) {
    user = await User.findByIdAndUpdate(
      userId,
      { $pull: { refreshTokens: { token: hashedOld } } },
      { new: true }
    );
    if (user) {
      await User.findByIdAndUpdate(userId, {
        $push: {
          refreshTokens: {
            token: newRefreshTokenHash,
            createdAt: now,
            expiresAt: newExpiresAt,
          },
        },
      });
    }
  } else {
    // Legacy compatibility: check embedded User.refreshTokens if no Session existed
    user = await User.findOneAndUpdate(
      { _id: userId, 'refreshTokens.token': hashedOld },
      { $pull: { refreshTokens: { token: hashedOld } } },
      { new: true }
    );

    if (user) {
      await Session.create({
        user: user._id,
        refreshTokenHash: newRefreshTokenHash,
        ip: meta.ip || null,
        userAgent: meta.userAgent || null,
        expiresAt: newExpiresAt,
      });
      await User.findByIdAndUpdate(user._id, {
        $push: {
          refreshTokens: {
            token: newRefreshTokenHash,
            createdAt: now,
            expiresAt: newExpiresAt,
          },
        },
      });
    }
  }

  if (!user || !user.isActive) {
    await revokeAllRefreshTokens(userId);
    logger.warn(`Refresh token reuse or invalid session for user ${userId}. All sessions revoked.`);
    throw new AuthError('Refresh token reuse detected. All sessions revoked.');
  }

  const accessToken = generateAccessToken(user, session ? session._id : null);

  return { accessToken, refreshToken: newRefreshToken, session, user };
}

/**
 * Revoke a single session: revoke its Session doc + refresh token, and blacklist its
 * access token (`jti`) & `sessionId` in Redis with automatic TTL.
 */
async function logoutSession({ userId, refreshToken = null, decodedAccessToken = null, rawAccessToken = null }) {
  const now = new Date();
  let revokedSessionId = decodedAccessToken?.sessionId || null;

  if (refreshToken) {
    const hashedToken = hashToken(refreshToken);
    const updatedSession = await Session.findOneAndUpdate(
      { user: userId, refreshTokenHash: hashedToken, revoked: false },
      { $set: { revoked: true, revokedAt: now } },
      { new: true }
    );
    if (updatedSession) {
      revokedSessionId = updatedSession._id.toString();
    }

    await User.findByIdAndUpdate(userId, {
      $pull: { refreshTokens: { token: hashedToken } },
    });
  } else if (revokedSessionId) {
    await Session.findOneAndUpdate(
      { _id: revokedSessionId, user: userId, revoked: false },
      { $set: { revoked: true, revokedAt: now } }
    );
  }

  if (decodedAccessToken || rawAccessToken) {
    await tokenBlocklist.blacklistAccessToken({
      jti: decodedAccessToken?.jti,
      exp: decodedAccessToken?.exp,
      rawToken: rawAccessToken,
    });
  }

  if (revokedSessionId) {
    await tokenBlocklist.blacklistSession(revokedSessionId);
  }

  logger.info(`Session logged out for user ${userId} (session=${revokedSessionId || 'n/a'})`);
  return { userId, sessionId: revokedSessionId };
}

/**
 * Revoke a specific refresh token
 * @param {string} userId - The user ID
 * @param {string} token - The plain refresh token to revoke
 * @returns {Promise<void>}
 */
async function revokeRefreshToken(userId, token) {
  await logoutSession({ userId, refreshToken: token });
}

/**
 * Revoke ALL refresh sessions AND invalidate ALL active access tokens across devices
 * (via Redis TTL blocklist + User.tokensRevokedBefore)
 * @param {string} userId - The user ID
 * @param {Object} [opts] - Optional current access token details ({ decodedAccessToken, rawAccessToken })
 * @returns {Promise<void>}
 */
async function revokeAllRefreshTokens(userId, opts = {}) {
  const now = new Date();
  const revokedAtMs = now.getTime();

  await Promise.all([
    Session.updateMany(
      { user: userId, revoked: false },
      { $set: { revoked: true, revokedAt: now } }
    ),
    User.findByIdAndUpdate(userId, {
      $set: {
        refreshTokens: [],
        tokensRevokedBefore: now,
      },
    }),
    tokenBlocklist.revokeAllUserAccessTokens(userId.toString(), revokedAtMs),
  ]);

  if (opts.decodedAccessToken || opts.rawAccessToken) {
    await tokenBlocklist.blacklistAccessToken({
      jti: opts.decodedAccessToken?.jti,
      exp: opts.decodedAccessToken?.exp,
      rawToken: opts.rawAccessToken,
    });
    if (opts.decodedAccessToken?.sessionId) {
      await tokenBlocklist.blacklistSession(opts.decodedAccessToken.sessionId);
    }
  }

  logger.info(`All sessions and refresh tokens revoked for user ${userId}`);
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
  createSessionAndTokens,
  rotateRefreshToken,
  logoutSession,
  revokeRefreshToken,
  revokeAllRefreshTokens,
  generatePasswordResetToken,
  verifyPasswordResetToken,
  hashToken,
};
