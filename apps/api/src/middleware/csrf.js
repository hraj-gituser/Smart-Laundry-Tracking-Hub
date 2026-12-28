/**
 * @module middleware/csrf
 * @description CSRF protection middleware for cookie-authenticated endpoints.
 * Enforces allowed Origin/Referer validation and requires a custom non-simple
 * request header (`X-Requested-With` or `X-CSRF-Protection`) so cross-site
 * forms and `no-cors` fetches cannot silently send HttpOnly cookies.
 */

'use strict';

const config = require('../config');
const logger = require('../utils/logger');

function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') return '';
  return value.trim().replace(/\/+$/, '');
}

function getAllowedOrigins() {
  const configured = config.cors?.origin;
  const list = Array.isArray(configured) ? configured : [configured];
  if (config.frontendUrl) {
    list.push(config.frontendUrl);
  }
  return list.map(normalizeOrigin).filter(Boolean);
}

function isOriginAllowed(origin, allowedOrigins) {
  if (!origin) return false;
  const normalized = normalizeOrigin(origin);
  if (allowedOrigins.includes('*')) return true;
  return allowedOrigins.includes(normalized);
}

/**
 * Verify Origin/Referer and custom CSRF header for cookie-authenticated routes.
 */
function verifyCsrf(req, res, next) {
  const allowedOrigins = getAllowedOrigins();
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const secFetchSite = req.headers['sec-fetch-site'];

  if (origin) {
    if (!isOriginAllowed(origin, allowedOrigins)) {
      logger.warn(`CSRF blocked request from untrusted origin: ${origin}`);
      return res.status(403).json({
        success: false,
        message: 'Cross-site request blocked: untrusted origin.',
        code: 'CSRF_ORIGIN_DENIED',
        errors: null,
      });
    }
  } else if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!isOriginAllowed(refOrigin, allowedOrigins)) {
        logger.warn(`CSRF blocked request from untrusted referer: ${referer}`);
        return res.status(403).json({
          success: false,
          message: 'Cross-site request blocked: untrusted referer.',
          code: 'CSRF_ORIGIN_DENIED',
          errors: null,
        });
      }
    } catch (_err) {
      return res.status(403).json({
        success: false,
        message: 'Cross-site request blocked: invalid referer.',
        code: 'CSRF_ORIGIN_DENIED',
        errors: null,
      });
    }
  }

  if (secFetchSite === 'cross-site' && (!origin || !isOriginAllowed(origin, allowedOrigins))) {
    logger.warn(`CSRF blocked cross-site Sec-Fetch-Site request`);
    return res.status(403).json({
      success: false,
      message: 'Cross-site request blocked.',
      code: 'CSRF_CROSS_SITE_BLOCKED',
      errors: null,
    });
  }

  const hasCustomHeader = Boolean(
    req.headers['x-requested-with'] || req.headers['x-csrf-protection']
  );

  if (!hasCustomHeader) {
    logger.warn(`CSRF blocked request missing custom header: ${req.method} ${req.originalUrl}`);
    return res.status(403).json({
      success: false,
      message: 'Missing required CSRF protection header.',
      code: 'CSRF_HEADER_MISSING',
      errors: null,
    });
  }

  return next();
}

module.exports = {
  verifyCsrf,
  getAllowedOrigins,
};
