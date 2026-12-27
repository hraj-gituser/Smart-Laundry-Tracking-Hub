/**
 * @file Machine Routes
 */

const { Router } = require('express');
const machineController = require('./machine.controller');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { createMachineSchema, updateMachineSchema, reportFaultSchema, updateStatusSchema } = require('./machine.validation');

const router = Router();

router.use(authenticate);

// All authenticated users can view machines
router.get('/', machineController.listMachines);
router.get('/:id/details', machineController.getMachineDetails);
router.get('/:id/history', machineController.getMachineHistory);
router.get('/:id/availability', machineController.getMachineAvailability);
router.get('/:id', machineController.getMachine);

// Any user can report a fault
router.post('/:id/fault-reports', validate(reportFaultSchema), machineController.reportFault);

// Admin/operator can manage machines
router.post('/', authorize('admin', 'super_admin'), validate(createMachineSchema), machineController.createMachine);
router.patch('/:id', authorize('admin', 'super_admin', 'operator'), validate(updateMachineSchema), machineController.updateMachine);
router.patch('/:id/status', authorize('admin', 'super_admin', 'operator'), validate(updateStatusSchema), machineController.updateMachineStatus);

module.exports = router;
