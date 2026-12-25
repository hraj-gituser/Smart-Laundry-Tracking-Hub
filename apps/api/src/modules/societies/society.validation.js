'use strict';

const { z } = require('zod');

/**
 * Schema for creating a new society
 */
const createSocietySchema = {
  body: z.object({
    name: z
      .string({ required_error: 'Society name is required' })
      .trim()
      .min(2, 'Society name must be at least 2 characters')
      .max(100, 'Society name must not exceed 100 characters'),
    address: z
      .string({ required_error: 'Address is required' })
      .trim()
      .min(5, 'Address must be at least 5 characters')
      .max(300, 'Address must not exceed 300 characters'),
    city: z
      .string()
      .trim()
      .min(2, 'City must be at least 2 characters')
      .max(100, 'City must not exceed 100 characters')
      .optional(),
    state: z
      .string()
      .trim()
      .min(2, 'State must be at least 2 characters')
      .max(100, 'State must not exceed 100 characters')
      .optional(),
    zipCode: z
      .string()
      .trim()
      .min(3, 'Zip code must be at least 3 characters')
      .max(20, 'Zip code must not exceed 20 characters')
      .optional(),
    contactEmail: z
      .string()
      .trim()
      .email('Invalid email format')
      .optional(),
    contactPhone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 characters')
      .max(20, 'Phone number must not exceed 20 characters')
      .optional(),
    maxAdvanceBookingDays: z
      .number()
      .int('Must be a whole number')
      .min(1, 'Must allow at least 1 day advance booking')
      .max(90, 'Cannot exceed 90 days advance booking')
      .optional(),
    facilities: z
      .array(
        z.object({
          name: z.string().trim().min(1, 'Facility name is required'),
          floor: z.string().trim().optional(),
          description: z.string().trim().optional(),
        })
      )
      .optional(),
  }),
};

/**
 * Schema for updating an existing society
 */
const updateSocietySchema = {
  params: z.object({
    id: z.string({ required_error: 'Society ID is required' }).min(1),
  }),
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Society name must be at least 2 characters')
      .max(100, 'Society name must not exceed 100 characters')
      .optional(),
    address: z
      .string()
      .trim()
      .min(5, 'Address must be at least 5 characters')
      .max(300, 'Address must not exceed 300 characters')
      .optional(),
    city: z
      .string()
      .trim()
      .min(2, 'City must be at least 2 characters')
      .max(100, 'City must not exceed 100 characters')
      .optional(),
    state: z
      .string()
      .trim()
      .min(2, 'State must be at least 2 characters')
      .max(100, 'State must not exceed 100 characters')
      .optional(),
    zipCode: z
      .string()
      .trim()
      .min(3, 'Zip code must be at least 3 characters')
      .max(20, 'Zip code must not exceed 20 characters')
      .optional(),
    contactEmail: z
      .string()
      .trim()
      .email('Invalid email format')
      .optional(),
    contactPhone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 characters')
      .max(20, 'Phone number must not exceed 20 characters')
      .optional(),
    maxAdvanceBookingDays: z
      .number()
      .int('Must be a whole number')
      .min(1, 'Must allow at least 1 day advance booking')
      .max(90, 'Cannot exceed 90 days advance booking')
      .optional(),
    facilities: z
      .array(
        z.object({
          name: z.string().trim().min(1, 'Facility name is required'),
          floor: z.string().trim().optional(),
          description: z.string().trim().optional(),
        })
      )
      .optional(),
  }),
};

/**
 * Schema for listing societies with pagination and search
 */
const getSocietiesSchema = {
  query: z.object({
    page: z
      .string()
      .transform((val) => parseInt(val, 10))
      .pipe(z.number().int().min(1).default(1))
      .optional(),
    limit: z
      .string()
      .transform((val) => parseInt(val, 10))
      .pipe(z.number().int().min(1).max(100).default(20))
      .optional(),
    search: z
      .string()
      .trim()
      .max(200, 'Search query too long')
      .optional(),
    isActive: z
      .string()
      .transform((val) => val === 'true')
      .optional(),
  }),
};

module.exports = {
  createSocietySchema,
  updateSocietySchema,
  getSocietiesSchema,
};
