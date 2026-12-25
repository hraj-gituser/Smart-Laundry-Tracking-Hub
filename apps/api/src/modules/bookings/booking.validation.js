/**
 * @file Booking Validation Schemas
 */

const { z } = require('zod');

const createHoldSchema = z.object({
  body: z.object({
    machineId: z.string().min(1, 'Machine ID is required'),
    slotDate: z.string().min(1, 'Slot date is required'),
    slotIndex: z.number().int().min(0, 'Slot index must be non-negative'),
    idempotencyKey: z.string().optional(),
  }),
});

const cancelBookingSchema = z.object({
  body: z.object({
    reason: z.string().optional(),
  }),
  params: z.object({
    id: z.string().min(1),
  }),
});

const getAvailabilitySchema = z.object({
  params: z.object({
    machineId: z.string().min(1),
  }),
  query: z.object({
    date: z.string().min(1, 'Date is required'),
  }),
});

const listBookingsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    sort: z.string().optional(),
    status: z.string().optional(),
    machineId: z.string().optional(),
    userId: z.string().optional(),
    date: z.string().optional(),
  }),
});

module.exports = {
  createHoldSchema,
  cancelBookingSchema,
  getAvailabilitySchema,
  listBookingsSchema,
};
