/**
 * @file User Controller
 * @description Request handlers for user management endpoints.
 */

const { ROLES, ROLE_HIERARCHY, successResponse, errorResponse } = require('@smart-laundry/shared');
const logger = require('../../utils/logger');
const { AppError, AuthError, NotFoundError, ValidationError, ConflictError } = require('../../utils/errors');
const User = require('./user.model');

/**
 * GET /users
 * Get paginated list of users with filters.
 * Admin sees only their society's users; super_admin sees all.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function getUsers(req, res, next) {
  try {
    const {
      page = 1,
      limit = 20,
      role,
      societyId,
      search,
      isActive,
    } = req.query;

    const skip = (page - 1) * limit;
    const filter = {};

    // Scope: admin only sees their society's users
    if (req.user.role === ROLES.ADMIN) {
      filter.societyId = req.user.societyId;
    } else if (req.user.role === ROLES.SUPER_ADMIN && societyId) {
      // Super admin can filter by society
      filter.societyId = societyId;
    }

    // Apply optional filters
    if (role) {
      filter.role = role;
    }

    if (typeof isActive === 'boolean') {
      filter.isActive = isActive;
    } else if (isActive !== undefined) {
      filter.isActive = isActive === 'true';
    }

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      filter.$or = [
        { firstName: searchRegex },
        { lastName: searchRegex },
        { email: searchRegex },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-refreshTokens -passwordResetToken -passwordResetExpires')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit, 10))
        .lean(),
      User.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    return res.status(200).json(
      successResponse('Users retrieved successfully', {
        users,
        pagination: {
          total,
          page: parseInt(page, 10),
          limit: parseInt(limit, 10),
          totalPages,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
        },
      })
    );
  } catch (err) {
    next(err);
  }
}

/**
 * GET /users/:id
 * Get a single user by ID.
 * Admin can only see users within their society.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function getUserById(req, res, next) {
  try {
    const { id } = req.params;

    const user = await User.findById(id)
      .select('-refreshTokens -passwordResetToken -passwordResetExpires')
      .populate('societyId')
      .lean();

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Admin can only view users in their own society
    if (
      req.user.role === ROLES.ADMIN &&
      user.societyId &&
      user.societyId.toString() !== req.user.societyId?.toString()
    ) {
      throw new AuthError('You do not have permission to view this user');
    }

    return res.status(200).json(
      successResponse('User retrieved successfully', { user })
    );
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /users/:id
 * Update a user's profile.
 * Users can update their own profile; admins can update their society's users.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const currentUserId = req.user.id || req.user._id;
    const { firstName, lastName, phone, unit, room } = req.body;

    // Check permissions
    const isOwnProfile = currentUserId.toString() === id;
    const isAdmin = req.user.role === ROLES.ADMIN;
    const isSuperAdmin = req.user.role === ROLES.SUPER_ADMIN;

    if (!isOwnProfile && !isAdmin && !isSuperAdmin) {
      throw new AuthError('You do not have permission to update this user');
    }

    // Admin can only update users in their society
    if (isAdmin && !isOwnProfile) {
      const targetUser = await User.findById(id).lean();
      if (!targetUser) {
        throw new NotFoundError('User not found');
      }
      if (targetUser.societyId?.toString() !== req.user.societyId?.toString()) {
        throw new AuthError('You do not have permission to update this user');
      }
    }

    // Build update object with only provided fields
    const updateData = {};
    if (firstName !== undefined) updateData.firstName = firstName;
    if (lastName !== undefined) updateData.lastName = lastName;
    if (phone !== undefined) updateData.phone = phone;
    if (unit !== undefined) updateData.unit = unit;
    if (room !== undefined) updateData.room = room;

    const updatedUser = await User.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    )
      .select('-refreshTokens -passwordResetToken -passwordResetExpires -password')
      .lean();

    if (!updatedUser) {
      throw new NotFoundError('User not found');
    }

    logger.info(`User updated: ${updatedUser.email} (${id}) by ${currentUserId}`);

    return res.status(200).json(
      successResponse('User updated successfully', { user: updatedUser })
    );
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /users/:id
 * Soft delete a user (set isActive=false). Admin/super_admin only.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;
    const currentUserId = (req.user.id || req.user._id).toString();

    // Prevent self-deletion
    if (currentUserId === id) {
      throw new ValidationError('You cannot delete your own account');
    }

    // Admin can only delete users in their society
    if (req.user.role === ROLES.ADMIN) {
      const targetUser = await User.findById(id).lean();
      if (!targetUser) {
        throw new NotFoundError('User not found');
      }
      if (targetUser.societyId?.toString() !== req.user.societyId?.toString()) {
        throw new AuthError('You do not have permission to delete this user');
      }
      // Admin cannot delete another admin or super_admin
      if (ROLE_HIERARCHY[targetUser.role] >= ROLE_HIERARCHY[ROLES.ADMIN]) {
        throw new AuthError('You do not have permission to delete this user');
      }
    }

    const user = await User.findByIdAndUpdate(
      id,
      { $set: { isActive: false } },
      { new: true }
    )
      .select('-refreshTokens -passwordResetToken -passwordResetExpires -password')
      .lean();

    if (!user) {
      throw new NotFoundError('User not found');
    }

    logger.info(`User soft-deleted: ${user.email} (${id}) by ${currentUserId}`);

    return res.status(200).json(
      successResponse('User deleted successfully', { user })
    );
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /users/:id/role
 * Update a user's role.
 * Super_admin can assign any role. Admin can assign roles below their level.
 * Cannot change own role.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function updateRole(req, res, next) {
  try {
    const { id } = req.params;
    const { role: newRole } = req.body;
    const currentUserId = (req.user.id || req.user._id).toString();

    // Cannot change own role
    if (currentUserId === id) {
      throw new ValidationError('You cannot change your own role');
    }

    const targetUser = await User.findById(id);
    if (!targetUser) {
      throw new NotFoundError('User not found');
    }

    // Admin restrictions
    if (req.user.role === ROLES.ADMIN) {
      // Admin can only modify users in their society
      if (targetUser.societyId?.toString() !== req.user.societyId?.toString()) {
        throw new AuthError('You do not have permission to change this user\'s role');
      }

      // Admin cannot assign a role equal to or higher than their own
      if (ROLE_HIERARCHY[newRole] >= ROLE_HIERARCHY[ROLES.ADMIN]) {
        throw new AuthError('You cannot assign a role equal to or higher than your own');
      }

      // Admin cannot change the role of someone at or above their level
      if (ROLE_HIERARCHY[targetUser.role] >= ROLE_HIERARCHY[ROLES.ADMIN]) {
        throw new AuthError('You do not have permission to change this user\'s role');
      }
    }

    targetUser.role = newRole;
    await targetUser.save({ validateBeforeSave: true });

    logger.info(`Role updated for user ${targetUser.email}: ${targetUser.role} -> ${newRole} by ${currentUserId}`);

    // Return sanitized user
    const updatedUser = await User.findById(id)
      .select('-refreshTokens -passwordResetToken -passwordResetExpires -password')
      .lean();

    return res.status(200).json(
      successResponse('User role updated successfully', { user: updatedUser })
    );
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
  updateRole,
};
