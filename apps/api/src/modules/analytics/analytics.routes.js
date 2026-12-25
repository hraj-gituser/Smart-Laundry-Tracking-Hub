const { Router } = require('express');
const ctrl = require('./analytics.controller');
const { authenticate, authorize } = require('../../middleware/auth');

const router = Router();
router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'operator'));

router.get('/overview', ctrl.overview);
router.get('/machine-usage', ctrl.machineUsage);
router.get('/booking-trends', ctrl.bookingTrends);
router.get('/peak-hours', ctrl.peakHours);

module.exports = router;
