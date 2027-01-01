/**
 * @smart-laundry/shared
 * Shared constants, enums, and validation schemas used by both frontend and backend
 */

// ============================================================
// USER ROLES
// ============================================================
const ROLES = {
  RESIDENT: 'resident',
  ADMIN: 'admin',
  OPERATOR: 'operator',
  MAINTENANCE: 'maintenance',
  SUPER_ADMIN: 'super_admin',
};

const ROLE_HIERARCHY = {
  [ROLES.SUPER_ADMIN]: 5,
  [ROLES.ADMIN]: 4,
  [ROLES.OPERATOR]: 3,
  [ROLES.MAINTENANCE]: 2,
  [ROLES.RESIDENT]: 1,
};

// ============================================================
// MACHINE STATUSES
// ============================================================
const MACHINE_STATUS = {
  AVAILABLE: 'AVAILABLE',
  RESERVED: 'RESERVED',
  IN_USE: 'IN_USE',
  MAINTENANCE: 'MAINTENANCE',
  OUT_OF_SERVICE: 'OUT_OF_SERVICE',
};

// Valid machine status transitions
const MACHINE_STATUS_TRANSITIONS = {
  [MACHINE_STATUS.AVAILABLE]: [MACHINE_STATUS.RESERVED, MACHINE_STATUS.IN_USE, MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE],
  [MACHINE_STATUS.RESERVED]: [MACHINE_STATUS.AVAILABLE, MACHINE_STATUS.IN_USE, MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE],
  [MACHINE_STATUS.IN_USE]: [MACHINE_STATUS.AVAILABLE, MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE],
  [MACHINE_STATUS.MAINTENANCE]: [MACHINE_STATUS.AVAILABLE, MACHINE_STATUS.OUT_OF_SERVICE],
  [MACHINE_STATUS.OUT_OF_SERVICE]: [MACHINE_STATUS.AVAILABLE, MACHINE_STATUS.MAINTENANCE],
};

// ============================================================
// MACHINE TYPES
// ============================================================
const MACHINE_TYPE = {
  WASHER_DRYER: 'washer_dryer', // Combined wash + dry, 40 min cycle
};

// ============================================================
// BOOKING STATUSES
// ============================================================
const BOOKING_STATUS = {
  HOLD: 'HOLD',
  CONFIRMED: 'CONFIRMED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
};

// Valid booking status transitions
const BOOKING_STATUS_TRANSITIONS = {
  [BOOKING_STATUS.HOLD]: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.EXPIRED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.CONFIRMED]: [BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.IN_PROGRESS]: [BOOKING_STATUS.COMPLETED],
  [BOOKING_STATUS.COMPLETED]: [],
  [BOOKING_STATUS.CANCELLED]: [],
  [BOOKING_STATUS.EXPIRED]: [],
};

// ============================================================
// MAINTENANCE STATUSES
// ============================================================
const MAINTENANCE_STATUS = {
  SCHEDULED: 'SCHEDULED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

const MAINTENANCE_PRIORITY = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
};

// ============================================================
// NOTIFICATION TYPES
// ============================================================
const NOTIFICATION_TYPE = {
  BOOKING_CONFIRMED: 'booking_confirmed',
  BOOKING_CANCELLED: 'booking_cancelled',
  BOOKING_REMINDER: 'booking_reminder',
  HOLD_EXPIRING: 'hold_expiring',
  HOLD_EXPIRED: 'hold_expired',
  CYCLE_STARTED: 'cycle_started',
  CYCLE_COMPLETED: 'cycle_completed',
  MAINTENANCE_SCHEDULED: 'maintenance_scheduled',
  MAINTENANCE_COMPLETED: 'maintenance_completed',
  FAULT_REPORTED: 'fault_reported',
  SYSTEM_ANNOUNCEMENT: 'system_announcement',
};

// ============================================================
// SOCKET EVENTS
// ============================================================
const SOCKET_EVENTS = {
  // Machine events
  MACHINE_STATUS_CHANGED: 'machine:status_changed',
  MACHINE_CYCLE_PROGRESS: 'machine:cycle_progress',
  MACHINE_CYCLE_COMPLETED: 'machine:cycle_completed',

  // Booking events
  BOOKING_CREATED: 'booking:created',
  BOOKING_CONFIRMED: 'booking:confirmed',
  BOOKING_CANCELLED: 'booking:cancelled',
  BOOKING_HOLD_EXPIRED: 'booking:hold_expired',
  BOOKING_STARTED: 'booking:started',
  BOOKING_COMPLETED: 'booking:completed',
  AVAILABILITY_UPDATED: 'booking:availability_updated',

  // Maintenance events
  MAINTENANCE_CREATED: 'maintenance:created',
  MAINTENANCE_UPDATED: 'maintenance:updated',
  MACHINE_FAULT_ALERT: 'machine:fault_alert',

  // Notification events
  NOTIFICATION_NEW: 'notification:new',
  NOTIFICATION_READ: 'notification:read',

  // Connection events
  JOIN_SOCIETY: 'join:society',
  LEAVE_SOCIETY: 'leave:society',
  SYNC_REQUEST: 'sync:request',
  SYNC_RESPONSE: 'sync:response',
  SERVER_TIME: 'server:time',
};

// ============================================================
// BOOKING CONSTANTS
// ============================================================
const BOOKING_CONSTANTS = {
  CYCLE_DURATION_MINUTES: 40,
  HOLD_EXPIRY_MINUTES: 5,
  MAX_ADVANCE_BOOKING_DAYS: 7,
  MIN_BOOKING_NOTICE_MINUTES: 5,
  MAX_ACTIVE_BOOKINGS_PER_USER: 3,
};

// ============================================================
// PAGINATION
// ============================================================
const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
};

// ============================================================
// API RESPONSE FORMATS
// ============================================================

/**
 * Create a standard success response
 */
function successResponse(dataOrMessage, messageOrData = 'Success', meta = {}) {
  let data = dataOrMessage;
  let message = 'Success';

  if (typeof dataOrMessage === 'string' && typeof messageOrData === 'object' && messageOrData !== null) {
    message = dataOrMessage;
    data = messageOrData;
  } else if (typeof messageOrData === 'string') {
    message = messageOrData;
    data = dataOrMessage;
  } else if (typeof dataOrMessage === 'object' && dataOrMessage !== null && typeof messageOrData === 'string') {
    data = dataOrMessage;
    message = messageOrData;
  }

  return {
    success: true,
    message,
    data,
    meta,
  };
}

/**
 * Create a standard error response
 */
function errorResponse(message, errors = [], code = 'ERROR') {
  return {
    success: false,
    message,
    code,
    errors,
  };
}

// ============================================================
// VALIDATION HELPERS
// ============================================================

/**
 * Check if a status transition is valid for machines
 */
function isValidMachineTransition(from, to) {
  const allowed = MACHINE_STATUS_TRANSITIONS[from];
  return allowed ? allowed.includes(to) : false;
}

/**
 * Check if a status transition is valid for bookings
 */
function isValidBookingTransition(from, to) {
  const allowed = BOOKING_STATUS_TRANSITIONS[from];
  return allowed ? allowed.includes(to) : false;
}

/**
 * Generate full 24-hour time slots for a given date
 */
function generateTimeSlots(date, cycleDuration = 40) {
  const slots = [];
  const dateObj = new Date(date);
  dateObj.setHours(0, 0, 0, 0);

  const endTime = new Date(dateObj.getTime() + 24 * 60 * 60 * 1000);

  while (dateObj.getTime() + cycleDuration * 60 * 1000 <= endTime.getTime()) {
    const slotStart = new Date(dateObj);
    const slotEnd = new Date(dateObj.getTime() + cycleDuration * 60 * 1000);

    slots.push({
      start: slotStart.toISOString(),
      end: slotEnd.toISOString(),
      label: `${slotStart.getHours().toString().padStart(2, '0')}:${slotStart.getMinutes().toString().padStart(2, '0')} - ${slotEnd.getHours().toString().padStart(2, '0')}:${slotEnd.getMinutes().toString().padStart(2, '0')}`,
    });

    dateObj.setTime(dateObj.getTime() + cycleDuration * 60 * 1000);
  }

  return slots;
}

/**
 * Validate email format
 */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Validate password strength
 */
function isValidPassword(password) {
  return password && password.length >= 8;
}

module.exports = {
  ROLES,
  ROLE_HIERARCHY,
  MACHINE_STATUS,
  MACHINE_STATUS_TRANSITIONS,
  MACHINE_TYPE,
  BOOKING_STATUS,
  BOOKING_STATUS_TRANSITIONS,
  MAINTENANCE_STATUS,
  MAINTENANCE_PRIORITY,
  NOTIFICATION_TYPE,
  SOCKET_EVENTS,
  BOOKING_CONSTANTS,
  PAGINATION,
  successResponse,
  errorResponse,
  isValidMachineTransition,
  isValidBookingTransition,
  generateTimeSlots,
  isValidEmail,
  isValidPassword,
};
