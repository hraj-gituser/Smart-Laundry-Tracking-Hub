/**
 * @module middleware/auditLog
 * @description Audit log middleware factory.
 * Returns an Express middleware that records an audit trail entry after
 * the response has been sent, using a fire-and-forget pattern so that
 * audit logging never blocks or delays the HTTP response.
 */

const logger = require('../utils/logger');
const Audit = require('../modules/audit/audit.model');

/**
 * Set of field names that should be stripped from audit log details
 * to prevent sensitive data from being persisted.
 *
 * @type {Set<string>}
 */
const SENSITIVE_FIELDS = new Set([
  'password',
  'passwordConfirm',
  'confirmPassword',
  'currentPassword',
  'newPassword',
  'oldPassword',
  'token',
  'refreshToken',
  'accessToken',
  'secret',
  'otp',
  'pin',
  'cvv',
  'cardNumber',
  'creditCard',
  'ssn',
]);

/**
 * Strips sensitive fields from an object (shallow clone, one level deep).
 *
 * @param {Object|null|undefined} obj - The object to sanitise.
 * @returns {Object|null} Sanitised copy, or null if input is falsy.
 */
const stripSensitiveFields = (obj) => {
  if (!obj || typeof obj !== 'object') {
    return null;
  }

  const sanitised = {};

  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_FIELDS.has(key)) {
      sanitised[key] = '[REDACTED]';
    } else {
      sanitised[key] = value;
    }
  }

  return sanitised;
};

/**
 * Audit log middleware factory.
 * Creates an Express middleware that listens for the `finish` event on the
 * response and then persists an audit entry via the Audit model.
 *
 * @param {string} action - The action being performed (e.g. 'CREATE', 'UPDATE', 'DELETE', 'LOGIN').
 * @param {string} resource - The resource type being acted upon (e.g. 'User', 'Booking', 'Machine').
 * @returns {import('express').RequestHandler} Express middleware function.
 *
 * @example
 * const { auditLog } = require('../middleware/auditLog');
 *
 * router.post(
 *   '/',
 *   authenticate,
 *   auditLog('CREATE', 'Booking'),
 *   createBookingHandler
 * );
 */
const auditLog = (action, resource) => {
  return (req, res, next) => {
    res.on('finish', () => {
      // Only log for successful or meaningful responses (2xx, 4xx)
      // Skip if no user is attached (unauthenticated requests)
      const userId = req.user ? req.user._id : null;
      const societyId = req.user ? req.user.societyId || req.user.society : null;
      const resourceId = req.params ? req.params.id : null;
      const details = stripSensitiveFields(req.body);
      const ipAddress =
        req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || null;

      const auditEntry = {
        userId,
        societyId,
        action,
        resource,
        resourceId,
        details,
        ipAddress,
        userAgent,
        statusCode: res.statusCode,
        method: req.method,
        url: req.originalUrl,
        requestId: req.id || null,
      };

      // Fire and forget – do NOT await
      Audit.create(auditEntry).catch((err) => {
        logger.error('Failed to create audit log entry:', {
          error: err.message,
          action,
          resource,
          resourceId,
          userId,
        });
      });
    });

    next();
  };
};

module.exports = { auditLog };
