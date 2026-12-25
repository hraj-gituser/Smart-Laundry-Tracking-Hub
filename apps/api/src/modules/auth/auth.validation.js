/**
 * @file Auth Validation Schemas
 * @description Zod schemas for validating auth-related request data
 */

const { z } = require('zod');
const { ROLES } = require('@smart-laundry/shared');

/**
 * Mongoose ObjectId regex pattern
 */
const objectIdPattern = /^[0-9a-fA-F]{24}$/;

/**
 * Schema for user registration
 */
const registerSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .trim()
      .toLowerCase(),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters'),
    firstName: z
      .string({ required_error: 'First name is required' })
      .min(1, 'First name is required')
      .max(50, 'First name must be at most 50 characters')
      .trim(),
    lastName: z
      .string({ required_error: 'Last name is required' })
      .min(1, 'Last name is required')
      .max(50, 'Last name must be at most 50 characters')
      .trim(),
    phone: z
      .string()
      .max(20, 'Phone number must be at most 20 characters')
      .trim()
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
});

/**
 * Schema for user login
 */
const loginSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .trim()
      .toLowerCase(),
    password: z
      .string({ required_error: 'Password is required' })
      .min(1, 'Password is required'),
  }),
});

/**
 * Schema for token refresh (refresh token comes from cookie, body is empty)
 */
const refreshSchema = z.object({
  body: z.object({}).strict().optional(),
});

/**
 * Schema for forgot password
 */
const forgotPasswordSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .trim()
      .toLowerCase(),
  }),
});

/**
 * Schema for reset password
 */
const resetPasswordSchema = z.object({
  body: z.object({
    token: z
      .string({ required_error: 'Reset token is required' })
      .min(1, 'Reset token is required'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters'),
  }),
});

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};
