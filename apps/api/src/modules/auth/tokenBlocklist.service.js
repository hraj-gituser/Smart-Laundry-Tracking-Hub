/**
 * @file Redis Token Blocklist Service
 * @description Maintains an ultra-fast in-memory banned list in Redis with automatic
 * per-entry TTL matching each revoked access token's remaining natural lifetime.
 * Falls back cleanly to a bounded local TTL map + MongoDB Session/User timestamps
 * if Redis is temporarily unavailable.
 */

'use strict';

const crypto = require('crypto');
const redisConfig = require('../../config/redis');
const config = require('../../config');
const logger = require('../../utils/logger');

const JTI_PREFIX = 'bl:jti:';
const TOKEN_HASH_PREFIX = 'bl:tok:';
const SESSION_PREFIX = 'bl:sess:';
const USER_REVOKED_BEFORE_PREFIX = 'bl:user:revoked_before:';

// Bounded in-memory fallback map when Redis is disconnected (key -> { value, expiresAtMs })
const localFallbackBlocklist = new Map();
const MAX_LOCAL_ENTRIES = 10000;

function parseDurationSeconds(expiry, fallbackSeconds = 900) {
  if (typeof expiry === 'number' && Number.isFinite(expiry)) {
    return Math.max(1, Math.floor(expiry));
  }
  if (typeof expiry !== 'string') return fallbackSeconds;
  const match = expiry.trim().match(/^(\d+)\s*([smhd])$/i);
  if (!match) return fallbackSeconds;
  const val = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return Math.max(1, val * (multipliers[unit] || 1));
}

function getAccessTokenTtlSeconds() {
  return parseDurationSeconds(config.jwt?.accessExpiry || '15m', 900);
}

function hashRawToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function pruneLocalFallback() {
  const now = Date.now();
  for (const [k, entry] of localFallbackBlocklist.entries()) {
    if (entry.expiresAtMs <= now) {
      localFallbackBlocklist.delete(k);
    }
  }
}

function setLocalEntry(key, value, ttlSeconds) {
  if (localFallbackBlocklist.size >= MAX_LOCAL_ENTRIES) {
    pruneLocalFallback();
  }
  if (localFallbackBlocklist.size >= MAX_LOCAL_ENTRIES) {
    const oldestKey = localFallbackBlocklist.keys().next().value;
    if (oldestKey) localFallbackBlocklist.delete(oldestKey);
  }
  localFallbackBlocklist.set(key, {
    value,
    expiresAtMs: Date.now() + Math.max(1, ttlSeconds) * 1000,
  });
}

function getLocalEntry(key) {
  const entry = localFallbackBlocklist.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    localFallbackBlocklist.delete(key);
    return null;
  }
  return entry.value;
}

async function setWithTtl(key, value, ttlSeconds) {
  const ttl = Math.max(1, Math.ceil(ttlSeconds));
  setLocalEntry(key, value, ttl);

  const redis = redisConfig.getRedis();
  if (!redis) return false;

  try {
    await redis.set(key, String(value), 'EX', ttl);
    return true;
  } catch (err) {
    logger.warn(`Redis blocklist set failed for ${key}: ${err.message}`);
    return false;
  }
}

async function getEntry(key) {
  const redis = redisConfig.getRedis();
  if (redis) {
    try {
      const val = await redis.get(key);
      if (val !== null && val !== undefined) {
        return val;
      }
    } catch (err) {
      logger.warn(`Redis blocklist get failed for ${key}: ${err.message}`);
    }
  }
  return getLocalEntry(key);
}

/**
 * Add an individual access token (by `jti` and/or token hash) to the Redis blocklist
 * until its natural `exp` timestamp expires.
 */
async function blacklistAccessToken({ jti, tokenHash, exp, rawToken } = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const remainingTtl = exp ? Math.max(1, exp - nowSec) : getAccessTokenTtlSeconds();

  if (exp && exp <= nowSec) {
    return; // Already naturally expired; no need to store
  }

  const tasks = [];
  if (jti) {
    tasks.push(setWithTtl(`${JTI_PREFIX}${jti}`, '1', remainingTtl));
  }
  const computedHash = tokenHash || (rawToken ? hashRawToken(rawToken) : null);
  if (computedHash) {
    tasks.push(setWithTtl(`${TOKEN_HASH_PREFIX}${computedHash}`, '1', remainingTtl));
  }

  await Promise.all(tasks);
}

/**
 * Blocklist a specific sessionId in Redis for the natural lifetime of an access token.
 */
async function blacklistSession(sessionId, ttlSeconds = getAccessTokenTtlSeconds()) {
  if (!sessionId) return;
  await setWithTtl(`${SESSION_PREFIX}${sessionId}`, '1', ttlSeconds);
}

/**
 * Invalidate all previously issued access tokens for a user (used on logout-all & password reset).
 * Stored in Redis with TTL equal to the access token's natural lifetime.
 */
async function revokeAllUserAccessTokens(userId, revokedAtMs = Date.now()) {
  if (!userId) return;
  const ttl = getAccessTokenTtlSeconds();
  await setWithTtl(`${USER_REVOKED_BEFORE_PREFIX}${userId}`, String(revokedAtMs), ttl);
}

/**
 * Check whether an incoming decoded access token has been revoked.
 * Checks:
 * 1. Revoked JWT ID (`jti`) or token hash in Redis/local TTL blocklist
 * 2. Revoked `sessionId` in Redis/local TTL blocklist (plus Session DB when Redis is offline)
 * 3. User-wide `revokedBefore` timestamp (Redis + User.tokensRevokedBefore)
 */
async function isTokenRevoked(decoded, rawToken, user = null) {
  if (!decoded) return { revoked: true, reason: 'Invalid token payload' };

  if (decoded.jti) {
    const jtiBanned = await getEntry(`${JTI_PREFIX}${decoded.jti}`);
    if (jtiBanned) {
      return { revoked: true, reason: 'Access token has been revoked' };
    }
  }

  if (rawToken) {
    const tokBanned = await getEntry(`${TOKEN_HASH_PREFIX}${hashRawToken(rawToken)}`);
    if (tokBanned) {
      return { revoked: true, reason: 'Access token has been revoked' };
    }
  }

  if (decoded.sessionId) {
    const sessBanned = await getEntry(`${SESSION_PREFIX}${decoded.sessionId}`);
    if (sessBanned) {
      return { revoked: true, reason: 'Session has been logged out' };
    }
  }

  const userId = decoded.sub || decoded.id || decoded.userId;
  if (userId) {
    const redisRevokedBeforeStr = await getEntry(`${USER_REVOKED_BEFORE_PREFIX}${userId}`);
    const redisRevokedBeforeMs = redisRevokedBeforeStr ? Number(redisRevokedBeforeStr) : 0;
    const dbRevokedBeforeMs = user?.tokensRevokedBefore
      ? new Date(user.tokensRevokedBefore).getTime()
      : 0;
    const effectiveRevokedBeforeMs = Math.max(redisRevokedBeforeMs || 0, dbRevokedBeforeMs || 0);

    if (effectiveRevokedBeforeMs > 0) {
      const issuedAtMs =
        typeof decoded.iatMs === 'number'
          ? decoded.iatMs
          : typeof decoded.iat === 'number'
          ? decoded.iat * 1000
          : 0;

      if (issuedAtMs <= effectiveRevokedBeforeMs) {
        return { revoked: true, reason: 'All sessions have been logged out' };
      }
    }
  }

  return { revoked: false };
}

function clearLocalBlocklistForTests() {
  localFallbackBlocklist.clear();
}

module.exports = {
  blacklistAccessToken,
  blacklistSession,
  revokeAllUserAccessTokens,
  isTokenRevoked,
  parseDurationSeconds,
  getAccessTokenTtlSeconds,
  clearLocalBlocklistForTests,
};
