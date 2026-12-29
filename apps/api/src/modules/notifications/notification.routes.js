const { Router } = require('express');
const ctrl = require('./notification.controller');
const { authenticate, authorize } = require('../../middleware/auth');

const router = Router();
router.use(authenticate);

router.get('/', ctrl.getNotifications);
router.patch('/read-all', ctrl.markAllAsRead);
router.patch('/:id/read', ctrl.markAsRead);
router.patch('/:id/resolve', authorize('admin', 'super_admin'), ctrl.resolveComplaint);

module.exports = router;
