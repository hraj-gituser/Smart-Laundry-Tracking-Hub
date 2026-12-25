/**
 * @file User Routes
 * @description Express router for user management endpoints.
 */

const { Router } = require('express');
const userController = require('./user.controller');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { ROLES } = require('@smart-laundry/shared');
const {
  getUsersSchema,
  getUserByIdSchema,
  updateUserSchema,
  updateRoleSchema,
} = require('./user.validation');

const router = Router();

/**
 * GET /users
 * List users with pagination and filters (admin/super_admin only)
 */
router.get(
  '/',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  validate(getUsersSchema),
  userController.getUsers
);

/**
 * GET /users/:id
 * Get a single user by ID (authenticated users)
 */
router.get(
  '/:id',
  authenticate,
  validate(getUserByIdSchema),
  userController.getUserById
);

/**
 * PUT /users/:id
 * Update a user's profile (authenticated users, scoped by permissions)
 */
router.put(
  '/:id',
  authenticate,
  validate(updateUserSchema),
  userController.updateUser
);

/**
 * DELETE /users/:id
 * Soft delete a user (admin/super_admin only)
 */
router.delete(
  '/:id',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  userController.deleteUser
);

/**
 * PATCH /users/:id/role
 * Update a user's role (admin/super_admin only)
 */
router.patch(
  '/:id/role',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  validate(updateRoleSchema),
  userController.updateRole
);

module.exports = router;
