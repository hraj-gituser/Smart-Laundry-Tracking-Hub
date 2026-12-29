'use strict';

const Society = require('./society.model');
const { getIO } = require('../../sockets');
const { ROLES, successResponse, errorResponse } = require('@smart-laundry/shared');
const logger = require('../../utils/logger');
const { AppError, NotFoundError, ConflictError, ValidationError } = require('../../utils/errors');

/**
 * Create a new society (super_admin only)
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
const createSociety = async (req, res, next) => {
  try {
    const { name, address, city, state, zipCode, contactEmail, contactPhone, maxAdvanceBookingDays, facilities } = req.body;

    // Check if a society with the same name already exists
    const existingSociety = await Society.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') }, isActive: true });
    if (existingSociety) {
      throw new ConflictError(`Society with name "${name}" already exists`);
    }

    const society = new Society({
      name,
      address,
      city,
      state,
      zipCode,
      contactEmail,
      contactPhone,
      maxAdvanceBookingDays: maxAdvanceBookingDays || 7,
      facilities: facilities || [],
      createdBy: req.user._id,
    });

    await society.save();

    logger.info(`Society created: ${society.name} by user ${req.user._id}`);

    try {
      const io = getIO();
      if (io) {
        io.emit('society:created', { _id: society._id, name: society.name });
      }
    } catch (_e) { /* ignore */ }

    return res.status(201).json(
      successResponse(society, 'Society created successfully')
    );
  } catch (error) {
    next(error);
  }
};

/**
 * List societies with pagination and search
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
const getSocieties = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;
    const { search, isActive } = req.query;

    const filter = {};

    // Apply isActive filter; default to showing only active if not specified
    if (typeof isActive !== 'undefined') {
      filter.isActive = isActive === 'true' || isActive === true;
    }

    // Apply text search filter across name, address, city
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      filter.$or = [
        { name: searchRegex },
        { address: searchRegex },
        { city: searchRegex },
      ];
    }

    // For non-super_admin users, restrict to their own society
    if (req.user.role === ROLES.ADMIN) {
      filter._id = req.user.societyId;
    } else if (req.user.role === ROLES.RESIDENT || req.user.role === ROLES.OPERATOR) {
      filter._id = req.user.societyId;
    }

    const [societies, total] = await Promise.all([
      Society.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Society.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    return res.status(200).json(
      successResponse(
        {
          societies,
          pagination: {
            page,
            limit,
            total,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
          },
        },
        'Societies fetched successfully'
      )
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Get a single society by ID
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
const getSocietyById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const society = await Society.findById(id).lean();
    if (!society) {
      throw new NotFoundError('Society not found');
    }

    return res.status(200).json(
      successResponse(society, 'Society fetched successfully')
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Update a society. Admin can update their own society, super_admin can update any.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
const updateSociety = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Admin can only update their own society
    if (req.user.role === ROLES.ADMIN) {
      if (!req.user.societyId || req.user.societyId.toString() !== id) {
        throw new AppError('You can only update your own society', 403);
      }
    }

    const society = await Society.findById(id);
    if (!society) {
      throw new NotFoundError('Society not found');
    }

    // Check for duplicate name if name is being changed
    if (req.body.name && req.body.name !== society.name) {
      const duplicate = await Society.findOne({
        name: { $regex: new RegExp(`^${req.body.name}$`, 'i') },
        _id: { $ne: id },
        isActive: true,
      });
      if (duplicate) {
        throw new ConflictError(`Society with name "${req.body.name}" already exists`);
      }
    }

    // Apply allowed updates
    const allowedFields = [
      'name', 'address', 'city', 'state', 'zipCode',
      'contactEmail', 'contactPhone',
      'maxAdvanceBookingDays', 'facilities',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        society[field] = req.body[field];
      }
    }

    society.updatedBy = req.user._id;
    await society.save();

    logger.info(`Society updated: ${society.name} by user ${req.user._id}`);

    return res.status(200).json(
      successResponse(society, 'Society updated successfully')
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Soft delete a society (set isActive to false). Super_admin only.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
const deleteSociety = async (req, res, next) => {
  try {
    const { id } = req.params;

    const society = await Society.findById(id);
    if (!society) {
      throw new NotFoundError('Society not found');
    }

    if (!society.isActive) {
      throw new ConflictError('Society is already deactivated');
    }

    society.isActive = false;
    society.updatedBy = req.user._id;
    await society.save();

    logger.info(`Society soft-deleted: ${society.name} by user ${req.user._id}`);

    return res.status(200).json(
      successResponse({ id: society._id }, 'Society deactivated successfully')
    );
  } catch (error) {
    next(error);
  }
};

const listPublicSocieties = async (_req, res, next) => {
  try {
    const societies = await Society.find({ isActive: true })
      .select('_id name city state')
      .sort({ createdAt: 1 });

    return res.status(200).json(
      successResponse(societies, 'Active hostels retrieved')
    );
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSociety,
  getSocieties,
  listPublicSocieties,
  getSocietyById,
  updateSociety,
  deleteSociety,
};
