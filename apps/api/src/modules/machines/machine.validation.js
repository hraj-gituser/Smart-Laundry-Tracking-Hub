'use strict';

const { z } = require('zod');
const { MACHINE_STATUS, MACHINE_TYPE } = require('@smart-laundry/shared');

/**
 * Collect valid enum values from the shared constants
 */
const validMachineStatuses = Object.values(MACHINE_STATUS);
const validMachineTypes = Object.values(MACHINE_TYPE);

/**
 * Schema for creating a new machine
 */
const createMachineSchema = {
  body: z.object({
    machineId: z
      .string({ required_error: 'Machine ID is required' })
      .trim()
      .min(1, 'Machine ID is required')
      .max(50, 'Machine ID must not exceed 50 characters'),
    societyId: z
      .string()
      .trim()
      .min(1, 'Society ID cannot be empty')
      .optional(),
    facilityName: z
      .string({ required_error: 'Facility name is required' })
      .trim()
      .min(1, 'Facility name is required')
      .max(100, 'Facility name must not exceed 100 characters'),
    machineName: z
      .string({ required_error: 'Machine name is required' })
      .trim()
      .min(1, 'Machine name is required')
      .max(100, 'Machine name must not exceed 100 characters'),
    machineType: z.enum(validMachineTypes, {
      required_error: 'Machine type is required',
      invalid_type_error: `Machine type must be one of: ${validMachineTypes.join(', ')}`,
    }),
    capacity: z
      .number({ required_error: 'Capacity is required' })
      .positive('Capacity must be a positive number')
      .max(100, 'Capacity must not exceed 100 kg'),
  }),
};

/**
 * Schema for updating an existing machine
 */
const updateMachineSchema = {
  params: z.object({
    id: z.string({ required_error: 'Machine ID is required' }).min(1),
  }),
  body: z.object({
    machineName: z
      .string()
      .trim()
      .min(1, 'Machine name cannot be empty')
      .max(100, 'Machine name must not exceed 100 characters')
      .optional(),
    capacity: z
      .number()
      .positive('Capacity must be a positive number')
      .max(100, 'Capacity must not exceed 100 kg')
      .optional(),
    facilityName: z
      .string()
      .trim()
      .min(1, 'Facility name cannot be empty')
      .max(100, 'Facility name must not exceed 100 characters')
      .optional(),
    metadata: z
      .record(z.unknown())
      .optional(),
  }),
};

/**
 * Schema for listing machines with filters
 */
const listMachinesSchema = {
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
    status: z
      .string()
      .refine((val) => validMachineStatuses.includes(val), {
        message: `Status must be one of: ${validMachineStatuses.join(', ')}`,
      })
      .optional(),
    societyId: z
      .string()
      .trim()
      .optional(),
    machineType: z
      .string()
      .refine((val) => validMachineTypes.includes(val), {
        message: `Machine type must be one of: ${validMachineTypes.join(', ')}`,
      })
      .optional(),
    facilityName: z
      .string()
      .trim()
      .optional(),
  }),
};

/**
 * Schema for updating machine status
 */
const updateStatusSchema = {
  params: z.object({
    id: z.string({ required_error: 'Machine ID is required' }).min(1),
  }),
  body: z.object({
    status: z.enum(validMachineStatuses, {
      required_error: 'Status is required',
      invalid_type_error: `Status must be one of: ${validMachineStatuses.join(', ')}`,
    }),
    reason: z
      .string()
      .trim()
      .max(500, 'Reason must not exceed 500 characters')
      .optional(),
  }),
};

/**
 * Schema for getting machine availability
 */
const getAvailabilitySchema = {
  params: z.object({
    id: z.string({ required_error: 'Machine ID is required' }).min(1),
  }),
  query: z.object({
    date: z
      .string({ required_error: 'Date is required' })
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format')
      .optional(),
  }),
};

/**
 * Schema for reporting a machine fault
 */
const reportFaultSchema = {
  params: z.object({
    id: z.string({ required_error: 'Machine ID is required' }).min(1),
  }),
  body: z.object({
    title: z
      .string({ required_error: 'Title is required' })
      .trim()
      .min(3, 'Title must be at least 3 characters')
      .max(200, 'Title must not exceed 200 characters'),
    description: z
      .string({ required_error: 'Description is required' })
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(2000, 'Description must not exceed 2000 characters'),
    priority: z
      .enum(['low', 'medium', 'high', 'critical'], {
        invalid_type_error: 'Priority must be one of: low, medium, high, critical',
      })
      .optional(),
  }),
};

module.exports = {
  createMachineSchema,
  updateMachineSchema,
  listMachinesSchema,
  updateStatusSchema,
  getAvailabilitySchema,
  reportFaultSchema,
};
