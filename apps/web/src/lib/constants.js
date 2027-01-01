/**
 * Constants imported/mirrored from shared package for frontend ESM use
 */

export const ROLES = {
  RESIDENT: 'resident',
  ADMIN: 'admin',
  OPERATOR: 'operator',
  MAINTENANCE: 'maintenance',
  SUPER_ADMIN: 'super_admin',
};

export const MACHINE_STATUS = {
  AVAILABLE: 'AVAILABLE',
  RESERVED: 'RESERVED',
  IN_USE: 'IN_USE',
  MAINTENANCE: 'MAINTENANCE',
  OUT_OF_SERVICE: 'OUT_OF_SERVICE',
};

export const BOOKING_STATUS = {
  HOLD: 'HOLD',
  CONFIRMED: 'CONFIRMED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
};

export const MAINTENANCE_STATUS = {
  SCHEDULED: 'SCHEDULED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

export const SOCKET_EVENTS = {
  MACHINE_STATUS_CHANGED: 'machine:status_changed',
  MACHINE_CYCLE_PROGRESS: 'machine:cycle_progress',
  MACHINE_CYCLE_COMPLETED: 'machine:cycle_completed',
  BOOKING_CREATED: 'booking:created',
  BOOKING_CONFIRMED: 'booking:confirmed',
  BOOKING_CANCELLED: 'booking:cancelled',
  BOOKING_HOLD_EXPIRED: 'booking:hold_expired',
  BOOKING_STARTED: 'booking:started',
  BOOKING_COMPLETED: 'booking:completed',
  AVAILABILITY_UPDATED: 'booking:availability_updated',
  NOTIFICATION_NEW: 'notification:new',
  NOTIFICATION_READ: 'notification:read',
  MACHINE_FAULT_ALERT: 'machine:fault_alert',
  JOIN_SOCIETY: 'join:society',
  LEAVE_SOCIETY: 'leave:society',
  SERVER_TIME: 'server:time',
  SYNC_REQUEST: 'sync:request',
};

export const BOOKING_CONSTANTS = {
  CYCLE_DURATION_MINUTES: 40,
  HOLD_EXPIRY_MINUTES: 5,
  MAX_ADVANCE_BOOKING_DAYS: 7,
};
