const { Router } = require('express');
const ctrl = require('./analytics.controller');
const { authenticate, authorize } = require('../../middleware/auth');

const router = Router();
router.use(authenticate);

// Restricted metrics for administrative / operational overview
router.get('/overview', authorize('admin', 'super_admin', 'operator'), ctrl.overview);
router.get('/machine-usage', authorize('admin', 'super_admin', 'operator'), ctrl.machineUsage);

// Shared visibility across all authenticated roles (tenant-scoped by societyId)
router.get('/booking-trends', ctrl.bookingTrends);
router.get('/peak-hours', ctrl.peakHours);

// Strictly Super Admin only: repeated faulty machine aggregation (>2 maintenances within 7 days)
router.get('/faulty-machines', authorize('super_admin'), ctrl.faultyMachines);

module.exports = router;
