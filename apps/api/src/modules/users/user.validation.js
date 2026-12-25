/**
 * @file User Validation Schemas
 * @description Zod schemas for validating user-related request data
 */

const { z } = require('zod');
const { ROLES } = require('@smart-laundry/shared');

/**
 * Mongoose ObjectId regex pattern
 */
const objectIdPattern = /^[0-9a-fA-F]{24}$/;

/**
 * Schema for listing users with pagination and filters
 */
const getUsersSchema = z.object({
  query: z.object({
    page: z
      .string()
      .transform((val) => parseInt(val, 10))
      .pipe(z.number().int().positive())
      .optional(),
    limit: z
      .string()
      .transform((val) => parseInt(val, 10))
      .pipe(z.number().int().positive().max(100))
      .optional(),
    role: z
      .enum(Object.values(ROLES), {
        errorMap: () => ({ message: `Role must be one of: ${Object.values(ROLES).join(', ')}` }),
      })
      .optional(),
    societyId: z
      .string()
      .regex(objectIdPattern, 'Invalid society ID')
      .optional(),
    search: z
      .string()
      .max(100, 'Search query must be at most 100 characters')
      .trim()
      .optional(),
    isActive: z
      .enum(['true', 'false'], {
        errorMap: () => ({ message: 'isActive must be "true" or "false"' }),
      })
      .transform((val) => val === 'true')
      .optional(),
  }),
});

/**
 * Schema for updating a user's profile
 */
const updateUserSchema = z.object({
  body: z.object({
    firstName: z
      .string()
      .min(1, 'First name cannot be empty')
      .max(50, 'First name must be at most 50 characters')
      .trim()
      .optional(),
    lastName: z
      .string()
      .min(1, 'Last name cannot be empty')
      .max(50, 'Last name must be at most 50 characters')
      .trim()
      .optional(),
    phone: z
      .string()
      .max(20, 'Phone number must be at most 20 characters')
      .trim()
      .optional(),
    unit: z
      .string()
      .max(20, 'Unit must be at most 20 characters')
      .trim()
      .optional(),
    room: z
      .string()
      .max(20, 'Room must be at most 20 characters')
      .trim()
      .optional(),
  }),
  params: z.object({
    id: z
      .string({ required_error: 'User ID is required' })
      .regex(objectIdPattern, 'Invalid user ID'),
  }),
});

/**
 * Schema for updating a user's role
 */
const updateRoleSchema = z.object({
  body: z.object({
    role: z.enum(Object.values(ROLES), {
      errorMap: (issue) => {
        if (issue.code === 'invalid_type') return { message: 'Role is required' };
        return { message: `Role must be one of: ${Object.values(ROLES).join(', ')}` };
      },
    }),
  }),
  params: z.object({
    id: z
      .string({ required_error: 'User ID is required' })
      .regex(objectIdPattern, 'Invalid user ID'),
  }),
});

/**
 * Schema for getting a user by ID
 */
const getUserByIdSchema = z.object({
  params: z.object({
    id: z
      .string({ required_error: 'User ID is required' })
      .regex(objectIdPattern, 'Invalid user ID'),
  }),
});

module.exports = {
  getUsersSchema,
  updateUserSchema,
  updateRoleSchema,
  getUserByIdSchema,
};
