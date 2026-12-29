'use strict';

const { Router } = require('express');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { ROLES } = require('@smart-laundry/shared');
const {
  createSocietySchema,
  updateSocietySchema,
  getSocietiesSchema,
} = require('./society.validation');
const {
  createSociety,
  getSocieties,
  listPublicSocieties,
  getSocietyById,
  updateSociety,
  deleteSociety,
} = require('./society.controller');

const router = Router();

/**
 * @route   POST /api/societies
 * @desc    Create a new society
 * @access  super_admin only
 */
router.post(
  '/',
  authenticate,
  authorize(ROLES.SUPER_ADMIN),
  validate(createSocietySchema),
  createSociety
);

/**
 * @route   GET /api/societies
 * @desc    List societies with pagination and search
 * @access  Authenticated users
 */
router.get(
  '/',
  authenticate,
  validate(getSocietiesSchema),
  getSocieties
);

router.get('/public', listPublicSocieties);

/**
 * @route   GET /api/societies/:id
 * @desc    Get a single society by ID
 * @access  Authenticated users
 */
router.get(
  '/:id',
  authenticate,
  getSocietyById
);

/**
 * @route   PUT /api/societies/:id
 * @desc    Update a society
 * @access  admin (own society), super_admin (any)
 */
router.put(
  '/:id',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  validate(updateSocietySchema),
  updateSociety
);

/**
 * @route   DELETE /api/societies/:id
 * @desc    Soft delete a society (deactivate)
 * @access  super_admin only
 */
router.delete(
  '/:id',
  authenticate,
  authorize(ROLES.SUPER_ADMIN),
  deleteSociety
);

module.exports = router;
