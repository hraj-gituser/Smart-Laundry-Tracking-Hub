/**
 * @file Auth Routes
 * @description Express router for authentication endpoints.
 */

const { Router } = require('express');
const authController = require('./auth.controller');
const { authenticate } = require('../../middleware/auth');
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
 * Refresh the access token using the refresh token cookie
 */
router.post(
  '/refresh',
  validate(refreshSchema),
  authController.refreshToken
);

/**
 * POST /auth/logout
 * Revoke refresh token and clear session cookie
 */
router.post(
  '/logout',
  authenticate,
  authController.logout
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
