/**
 * @file Audit Service
 */
const AuditLog = require('./audit.model');
const logger = require('../../utils/logger');

async function createAuditLog({ userId, societyId, action, resource, resourceId, details, ipAddress, userAgent }) {
  try {
    return await AuditLog.create({
      userId, societyId, action, resource, resourceId, details, ipAddress, userAgent, timestamp: new Date(),
    });
  } catch (err) {
    logger.error(`Audit log creation failed: ${err.message}`);
    return null;
  }
}

module.exports = { createAuditLog };
