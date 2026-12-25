const { Router } = require('express');
const ctrl = require('./maintenance.controller');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { createMaintenanceSchema, updateMaintenanceSchema } = require('./maintenance.validation');

const router = Router();
router.use(authenticate);

router.get('/', authorize('admin', 'super_admin', 'operator', 'maintenance'), ctrl.listMaintenance);
router.post('/', authorize('admin', 'super_admin', 'operator', 'maintenance'), validate(createMaintenanceSchema), ctrl.createMaintenance);
router.get('/:id', authorize('admin', 'super_admin', 'operator', 'maintenance'), ctrl.getMaintenance);
router.patch('/:id', authorize('admin', 'super_admin', 'operator', 'maintenance'), validate(updateMaintenanceSchema), ctrl.updateMaintenance);

module.exports = router;
