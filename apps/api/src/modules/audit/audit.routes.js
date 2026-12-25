const { Router } = require('express');
const { listAuditLogs } = require('./audit.controller');
const { authenticate, authorize } = require('../../middleware/auth');

const router = Router();
router.use(authenticate);
router.get('/', authorize('admin', 'super_admin'), listAuditLogs);

module.exports = router;
