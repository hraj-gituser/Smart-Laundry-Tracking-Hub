const { z } = require('zod');

const createMaintenanceSchema = {
  body: z.object({
    machineId: z.string().min(1, 'Machine ID is required'),
    societyId: z.string().optional(),
    title: z.string().min(3).max(200),
    description: z.string().min(10).max(2000),
    priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
    scheduledStart: z.string().min(1, 'Scheduled start is required'),
    scheduledEnd: z.string().min(1, 'Scheduled end is required'),
    assignedTo: z.string().optional(),
  }),
};
 
const updateMaintenanceSchema = {
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    title: z.string().min(3).max(200).optional(),
    description: z.string().min(10).max(2000).optional(),
    priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
    status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
    scheduledStart: z.string().optional(),
    scheduledEnd: z.string().optional(),
    assignedTo: z.string().optional(),
    resolution: z.string().max(2000).optional(),
  }),
};

module.exports = { createMaintenanceSchema, updateMaintenanceSchema };
