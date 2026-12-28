/**
 * @file Auth Routes
 * @description Express router for authentication endpoints.
 */

const { Router } = require('express');
const authController = require('./auth.controller');
const { authenticate, authenticateLogout } = require('../../middleware/auth');
const { verifyCsrf } = require('../../middleware/csrf');
const validate = require('../../middleware/validate');
const {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} = require('./auth.validation');

const router = Router();

/**
 * POST /auth/register
 * Register a new user account
 */
router.post(
  '/register',
  validate(registerSchema),
  authController.register
);

/**
 * POST /auth/login
 * Authenticate with email and password
 */
router.post(
  '/login',
  validate(loginSchema),
  authController.login
);

/**
 * POST /auth/refresh
 * Refresh the access token using the refresh token cookie (CSRF-protected)
 */
router.post(
  '/refresh',
  verifyCsrf,
  validate(refreshSchema),
  authController.refreshToken
);

/**
 * POST /auth/logout
 * Revoke session + refresh token, blacklist access token, disconnect socket, clear cookie
 */
router.post(
  '/logout',
  authenticateLogout,
  authController.logout
);

/**
 * POST /auth/logout-all
 * Revoke all active sessions and access tokens across every device & disconnect sockets
 */
router.post(
  '/logout-all',
  authenticateLogout,
  authController.logoutAll
);

/**
 * GET /auth/me
 * Get the currently authenticated user's profile
 */
router.get(
  '/me',
  authenticate,
  authController.getMe
);

/**
 * POST /auth/forgot-password
 * Request a password reset token
 */
router.post(
  '/forgot-password',
  validate(forgotPasswordSchema),
  authController.forgotPassword
);

/**
 * POST /auth/reset-password
 * Reset password using a valid reset token
 */
router.post(
  '/reset-password',
  validate(resetPasswordSchema),
  authController.resetPassword
);

module.exports = router;
