/**
 * @file Helper utilities
 * @description Date helpers, slot calculations, pagination helpers
 */

const { BOOKING_CONSTANTS } = require('@smart-laundry/shared');

if (!process.env.TZ) {
  process.env.TZ = 'Asia/Kolkata';
}

function parseCalendarDateParts(date) {
  if (typeof date === 'string') {
    const match = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
    }
  }
  const dateObj = new Date(date);
  return {
    year: dateObj.getFullYear(),
    month: dateObj.getMonth() + 1,
    day: dateObj.getDate(),
  };
}

/**
 * Calculate all 40-minute slot boundaries for a full 24-hour day
 * @param {Date|string} date - The date to generate slots for
 * @returns {Array<{index: number, start: Date, end: Date, label: string}>}
 */
function generateSlots(date) {
  const cycleDuration = BOOKING_CONSTANTS.CYCLE_DURATION_MINUTES;

  const { year, month, day } = parseCalendarDateParts(date);
  const dayStart = new Date(year, month - 1, day, 0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const slots = [];
  let index = 0;
  let current = new Date(dayStart);

  while (current.getTime() + cycleDuration * 60 * 1000 <= dayEnd.getTime()) {
    const slotStart = new Date(current);
    const slotEnd = new Date(current.getTime() + cycleDuration * 60 * 1000);

    slots.push({
      index,
      start: slotStart,
      end: slotEnd,
      label: `${pad(slotStart.getHours())}:${pad(slotStart.getMinutes())} - ${pad(slotEnd.getHours())}:${pad(slotEnd.getMinutes())}`,
    });

    index++;
    current = new Date(current.getTime() + cycleDuration * 60 * 1000);
  }

  return slots;
}

function pad(n) {
  return n.toString().padStart(2, '0');
}

/**
 * Get the date-only portion of a Date object (midnight UTC)
 * @param {Date|string} date
 * @returns {Date}
 */
function getDateOnly(date) {
  const { year, month, day } = parseCalendarDateParts(date);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Parse pagination params from query
 * @param {Object} query - { page, limit }
 * @returns {{ page: number, limit: number, skip: number }}
 */
function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

/**
 * Build paginated response metadata
 * @param {number} total - Total document count
 * @param {number} page - Current page
 * @param {number} limit - Page size
 * @returns {Object}
 */
function paginationMeta(total, page, limit) {
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasMore: page * limit < total,
  };
}

/**
 * Parse sort params from query
 * @param {string} sortStr - e.g. '-createdAt' or 'name'
 * @returns {Object} Mongoose sort object
 */
function parseSort(sortStr) {
  if (!sortStr) return { createdAt: -1 };
  const sort = {};
  sortStr.split(',').forEach((field) => {
    if (field.startsWith('-')) {
      sort[field.slice(1)] = -1;
    } else {
      sort[field] = 1;
    }
  });
  return sort;
}

/**
 * Check if a date is in the past
 * @param {Date} date
 * @returns {boolean}
 */
function isPast(date) {
  return new Date(date) < new Date();
}

/**
 * Check if a time range overlaps with another
 * @param {Date} start1
 * @param {Date} end1
 * @param {Date} start2
 * @param {Date} end2
 * @returns {boolean}
 */
function timeRangesOverlap(start1, end1, start2, end2) {
  return new Date(start1) < new Date(end2) && new Date(start2) < new Date(end1);
}

function formatIST(date) {
  if (!date) return '-';
  return new Date(date).toLocaleString('en-IN', {
    timeZone: process.env.TZ || 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

module.exports = {
  generateSlots,
  getDateOnly,
  formatIST,
  parsePagination,
  paginationMeta,
  parseSort,
  isPast,
  timeRangesOverlap,
  pad,
};
