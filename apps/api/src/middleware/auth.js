/**
 * @module middleware/auth
 * @description Authentication and authorization middleware for JWT-based access control.
 */

const jwt = require('jsonwebtoken');
const config = require('../config');
const logger = require('../utils/logger');
const User = require('../modules/users/user.model');
const Session = require('../modules/auth/session.model');
const tokenBlocklist = require('../modules/auth/tokenBlocklist.service');
const { verifyCsrf } = require('./csrf');

/**
 * Authenticate middleware.
 * Extracts JWT from the Authorization header, verifies it, looks up the user
 * in the database, and attaches the user document to req.user.
 *
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next function.
 * @returns {void}
 */
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. No token provided.',
        code: 'AUTH_TOKEN_MISSING',
        errors: null,
      });
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. No token provided.',
        code: 'AUTH_TOKEN_MISSING',
        errors: null,
      });
    }

    /** @type {{ sub: string, iat: number, exp: number }} */
    let decoded;
    try {
      decoded = jwt.verify(token, config.jwt.accessSecret);
    } catch (jwtError) {
      if (jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: 'Token has expired. Please log in again.',
          code: 'AUTH_TOKEN_EXPIRED',
          errors: null,
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token.',
        code: 'AUTH_TOKEN_INVALID',
        errors: null,
      });
    }

    const userId = decoded.sub || decoded.id || decoded.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token payload.',
        code: 'AUTH_TOKEN_INVALID',
        errors: null,
      });
    }

    const user = await User.findById(userId).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User associated with this token no longer exists.',
        code: 'AUTH_USER_NOT_FOUND',
        errors: null,
      });
    }

    if (user.isActive === false || user.status === 'blocked') {
      return res.status(401).json({
        success: false,
        message: 'Your account has been deactivated or blocked.',
        code: 'AUTH_ACCOUNT_DISABLED',
        errors: null,
      });
    }

    // Check Redis/local TTL blocklist & user-wide revocation timestamp
    const revokeStatus = await tokenBlocklist.isTokenRevoked(decoded, token, user);
    if (revokeStatus.revoked) {
      return res.status(401).json({
        success: false,
        message: revokeStatus.reason || 'Token has been revoked. Please log in again.',
        code: 'AUTH_TOKEN_REVOKED',
        errors: null,
      });
    }

    // Durable fallback when Redis is unavailable: verify the session wasn't logged out
    if (decoded.sessionId) {
      const activeSession = await Session.exists({
        _id: decoded.sessionId,
        user: user._id,
        revoked: false,
      });
      if (!activeSession) {
        return res.status(401).json({
          success: false,
          message: 'Session has been logged out. Please log in again.',
          code: 'AUTH_TOKEN_REVOKED',
          errors: null,
        });
      }
    }

    req.user = user;
    req.auth = decoded;
    req.accessToken = token;
    next();
  } catch (error) {
    logger.error('Authentication middleware error:', error);
    return res.status(401).json({
      success: false,
      message: 'Authentication failed.',
      code: 'AUTH_FAILED',
      errors: null,
    });
  }
};

/**
 * Authorization middleware factory.
 * Returns a middleware that checks whether the authenticated user's role
 * is included in the list of allowed roles.
 *
 * @param {...string} roles - Allowed roles (e.g. 'admin', 'manager', 'resident').
 * @returns {import('express').RequestHandler} Express middleware function.
 *
 * @example
 * router.get('/admin-only', authenticate, authorize('admin'), handler);
 * router.get('/staff', authenticate, authorize('admin', 'manager'), handler);
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required before authorization.',
        code: 'AUTH_REQUIRED',
        errors: null,
      });
    }

    if (!roles.length) {
      return next();
    }

    const userRole = req.user.role;

    if (!roles.includes(userRole)) {
      logger.warn(
        `Authorization denied for user ${req.user._id} with role "${userRole}". Required: [${roles.join(', ')}]`
      );
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.',
        code: 'AUTH_FORBIDDEN',
        errors: null,
      });
    }

    next();
  };
};

/**
 * Optional authentication middleware.
 * Behaves like `authenticate` but does NOT fail when no token is provided
 * or the token is invalid. Instead, it sets req.user to null and proceeds.
 *
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next function.
 * @returns {void}
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      req.user = null;
      return next();
    }

    let decoded;
    try {
      decoded = jwt.verify(token, config.jwt.accessSecret);
    } catch (_jwtError) {
      req.user = null;
      return next();
    }

    const userId = decoded.sub || decoded.id || decoded.userId;

    if (!userId) {
      req.user = null;
      return next();
    }

    const user = await User.findById(userId).select('-password');

    if (!user || user.isActive === false || user.status === 'blocked') {
      req.user = null;
      return next();
    }

    const revokeStatus = await tokenBlocklist.isTokenRevoked(decoded, token, user);
    if (revokeStatus.revoked) {
      req.user = null;
      return next();
    }

    if (decoded.sessionId) {
      const activeSession = await Session.exists({
        _id: decoded.sessionId,
        user: user._id,
        revoked: false,
      });
      if (!activeSession) {
        req.user = null;
        return next();
      }
    }

    req.user = user;
    req.auth = decoded;
    req.accessToken = token;
    next();
  } catch (error) {
    logger.error('Optional auth middleware error:', error);
    req.user = null;
    next();
  }
};

/**
 * Auth middleware for `/logout` and `/logout-all`.
 * Allows authenticating via Bearer access token OR (when CSRF-verified) via `refreshToken` cookie,
 * so even users whose 15-minute access token just expired can cleanly revoke their session & disconnect sockets.
 */
const authenticateLogout = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authenticate(req, res, next);
  }

  const refreshCookie = req.cookies && req.cookies.refreshToken;
  if (!refreshCookie) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. No token provided.',
      code: 'AUTH_TOKEN_MISSING',
      errors: null,
    });
  }

  // Cookie-only logout must pass CSRF protection (Origin/Referer + custom header)
  return verifyCsrf(req, res, async () => {
    try {
      const decoded = jwt.verify(refreshCookie, config.jwt.refreshSecret);
      const user = await User.findById(decoded.id).select('-password');
      if (!user || user.isActive === false) {
        return res.status(401).json({
          success: false,
          message: 'Invalid authentication session.',
          code: 'AUTH_TOKEN_INVALID',
          errors: null,
        });
      }
      req.user = user;
      return next();
    } catch (_err) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token.',
        code: 'AUTH_TOKEN_INVALID',
        errors: null,
      });
    }
  });
};

module.exports = {
  authenticate,
  authorize,
  optionalAuth,
  authenticateLogout,
};
