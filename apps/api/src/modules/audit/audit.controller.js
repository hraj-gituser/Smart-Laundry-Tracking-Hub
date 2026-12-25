const AuditLog = require('./audit.model');
const { successResponse } = require('@smart-laundry/shared');
const { parsePagination, paginationMeta } = require('../../utils/helpers');

async function listAuditLogs(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.user.role === 'admin') filter.societyId = req.user.societyId;
    if (req.query.userId) filter.userId = req.query.userId;
    if (req.query.action) filter.action = req.query.action;
    if (req.query.resource) filter.resource = req.query.resource;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('userId', 'firstName lastName email')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit),
      AuditLog.countDocuments(filter),
    ]);
    res.json(successResponse(logs, 'Audit logs retrieved', paginationMeta(total, page, limit)));
  } catch (error) {
    next(error);
  }
}

module.exports = { listAuditLogs };
