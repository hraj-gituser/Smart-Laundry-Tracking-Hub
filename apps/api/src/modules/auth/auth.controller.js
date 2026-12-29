/**
 * @file Auth Controller
 * @description Request handlers for authentication endpoints.
 */

const config = require('../../config');
const logger = require('../../utils/logger');
const { successResponse } = require('@smart-laundry/shared');
const { AuthError, NotFoundError, ConflictError } = require('../../utils/errors');
const User = require('../users/user.model');
const Society = require('../societies/society.model');
const authService = require('./auth.service');
const { disconnectUserSockets } = require('../../sockets');

/**
 * Build cookie options for the refresh token
 * @returns {Object} Cookie options object
 */
function getRefreshCookieOptions() {
  const sameSite = config.cookie.sameSite || (config.env === 'production' ? 'none' : 'lax');
  const secure = config.cookie.secure || sameSite === 'none';
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/api/v1/auth',
    maxAge: config.jwt.refreshCookieMaxAge || 7 * 24 * 60 * 60 * 1000, // 7 days default
  };
}

/**
 * Sanitize user object for API response (remove sensitive fields)
 * @param {Object} user - Mongoose user document
 * @returns {Object} Sanitized user data
 */
function sanitizeUser(user) {
  const userObj = user.toObject ? user.toObject() : { ...user };
  delete userObj.password;
  delete userObj.refreshTokens;
  delete userObj.passwordResetToken;
  delete userObj.passwordResetExpires;
  delete userObj.__v;
  return userObj;
}

/**
 * POST /auth/register
 * Register a new user, generate tokens, set refresh cookie
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function register(req, res, next) {
  try {
    const { email, password, firstName, lastName, phone, role, societyId, unit, room } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new ConflictError('A user with this email already exists');
    }

    // Verify selected hostel if provided, otherwise assign default active hostel
    let resolvedSocietyId = societyId;
    if (resolvedSocietyId) {
      const selectedSociety = await Society.findOne({ _id: resolvedSocietyId, isActive: true });
      if (!selectedSociety) {
        throw new NotFoundError('Selected hostel not found or inactive');
      }
      resolvedSocietyId = selectedSociety._id;
    } else {
      const defaultSociety = await Society.findOne({ isActive: true }).sort({ createdAt: 1 });
      if (defaultSociety) {
        resolvedSocietyId = defaultSociety._id;
      }
    }

    // Create user
    const user = await User.create({
      email,
      password,
      firstName,
      lastName,
      phone,
      role,
      societyId: resolvedSocietyId,
      unit,
      room,
    });

    // Generate session & tokens
    const { accessToken, refreshToken } = await authService.createSessionAndTokens(user, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Set refresh token cookie
    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions());

    logger.info(`User registered: ${user.email} (${user._id})`);

    return res.status(201).json(
      successResponse(
        {
          accessToken,
          user: sanitizeUser(user),
        },
        'User registered successfully'
      )
    );
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/login
 * Authenticate user with email/password, generate tokens
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    // Find user with password field included
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      throw new AuthError('Invalid email or password');
    }

    if (!user.isActive) {
      throw new AuthError('Account has been deactivated. Please contact support.');
    }

    // Compare password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new AuthError('Invalid email or password');
    }

    // Generate session & tokens
    const { accessToken, refreshToken } = await authService.createSessionAndTokens(user, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Set refresh token cookie
    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions());

    // Update last login timestamp
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    logger.info(`User logged in: ${user.email} (${user._id})`);

    return res.status(200).json(
      successResponse(
        {
          accessToken,
          user: sanitizeUser(user),
        },
        'Login successful'
      )
    );
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/refresh
 * Rotate refresh token and return new access token
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function refreshToken(req, res, next) {
  try {
    const token = req.cookies && req.cookies.refreshToken;
    if (!token) {
      throw new AuthError('Refresh token not provided');
    }

    // Decode to get userId without full verification (rotateRefreshToken will verify)
    const jwt = require('jsonwebtoken');
    let decoded;
    try {
      decoded = jwt.verify(token, config.jwt.refreshSecret);
    } catch (err) {
      throw new AuthError('Invalid or expired refresh token');
    }

    const result = await authService.rotateRefreshToken(decoded.id, token, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Set new refresh token cookie
    res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions());

    return res.status(200).json(
      successResponse(
        {
          accessToken: result.accessToken,
          user: result.user ? sanitizeUser(result.user) : undefined,
        },
        'Token refreshed successfully'
      )
    );
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/logout
 * Revoke current session/refresh token, add current access token (jti) to Redis blocklist,
 * clear HttpOnly cookie, and disconnect active WebSocket connection(s) for this session.
 */
async function logout(req, res, next) {
  try {
    const token = req.cookies && req.cookies.refreshToken;
    const userId = (req.user?.id || req.user?._id || '').toString();

    const { sessionId } = await authService.logoutSession({
      userId,
      refreshToken: token,
      decodedAccessToken: req.auth || null,
      rawAccessToken: req.accessToken || null,
    });

    // Immediately disconnect active WebSocket(s) for this user session
    await disconnectUserSockets(userId, {
      sessionId: sessionId || req.auth?.sessionId || null,
      reason: 'Logged out',
    });

    // Clear the refresh token cookie
    const sameSite = config.cookie.sameSite || (config.env === 'production' ? 'none' : 'lax');
    const secure = config.cookie.secure || sameSite === 'none';
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure,
      sameSite,
      path: '/api/v1/auth',
    });

    logger.info(`User logged out: ${req.user?.email || userId}`);

    return res.status(200).json(successResponse({ loggedOut: true }, 'Logged out successfully'));
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/logout-all
 * Revoke ALL active sessions and refresh tokens across every device, blacklist all
 * outstanding access tokens in Redis + DB, clear cookie, and disconnect all WebSockets.
 */
async function logoutAll(req, res, next) {
  try {
    const userId = (req.user?.id || req.user?._id || '').toString();

    await authService.revokeAllRefreshTokens(userId, {
      decodedAccessToken: req.auth || null,
      rawAccessToken: req.accessToken || null,
    });

    // Disconnect ALL live WebSocket connections belonging to this user on every device
    await disconnectUserSockets(userId, {
      reason: 'Logged out from all devices',
    });

    // Clear the refresh token cookie
    const sameSite = config.cookie.sameSite || (config.env === 'production' ? 'none' : 'lax');
    const secure = config.cookie.secure || sameSite === 'none';
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure,
      sameSite,
      path: '/api/v1/auth',
    });

    logger.info(`User logged out from all devices: ${req.user?.email || userId}`);

    return res
      .status(200)
      .json(successResponse({ loggedOutAll: true }, 'Logged out from all devices successfully'));
  } catch (err) {
    next(err);
  }
}

/**
 * GET /auth/me
 * Return the authenticated user's profile
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.id).populate('societyId');
    if (!user) {
      throw new NotFoundError('User not found');
    }

    return res.status(200).json(
      successResponse(
        {
          user: sanitizeUser(user),
        },
        'User profile retrieved'
      )
    );
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/forgot-password
 * Generate a password reset token and (in dev) log it
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });

    // Always return success to prevent email enumeration
    if (!user) {
      logger.warn(`Password reset requested for non-existent email: ${email}`);
      return res.status(200).json(
        successResponse('If an account with that email exists, a password reset link has been sent.')
      );
    }

    const resetToken = await authService.generatePasswordResetToken(user._id);

    // In development mode, log the reset token for testing
    if (config.env === 'development') {
      logger.info(`[DEV] Password reset token for ${email}: ${resetToken}`);
      logger.info(`[DEV] Reset URL: ${config.clientUrl || 'http://localhost:3000'}/reset-password?token=${resetToken}`);
    }

    // In production, you would send an email here
    // await emailService.sendPasswordResetEmail(user.email, resetToken);

    logger.info(`Password reset token generated for user: ${email}`);

    return res.status(200).json(
      successResponse('If an account with that email exists, a password reset link has been sent.')
    );
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/reset-password
 * Verify reset token, update password, clear reset fields, revoke all refresh tokens
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body;

    // Verify the reset token and get the user
    const user = await authService.verifyPasswordResetToken(token);

    // Update password
    user.password = password;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    // Revoke all sessions, refresh tokens, and access tokens (force re-login on all devices)
    await authService.revokeAllRefreshTokens(user._id);
    await disconnectUserSockets(user._id.toString(), {
      reason: 'Password reset — please log in again',
    });

    logger.info(`Password reset successfully for user: ${user.email}`);

    return res.status(200).json(
      successResponse(null, 'Password has been reset successfully. Please log in with your new password.')
    );
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  logoutAll,
  getMe,
  forgotPassword,
  resetPassword,
};
