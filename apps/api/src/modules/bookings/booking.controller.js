/**
 * @file Booking Controller
 * @description HTTP handlers for booking operations
 */

const bookingService = require('./booking.service');
const Booking = require('./booking.model');
const { successResponse, BOOKING_STATUS } = require('@smart-laundry/shared');
const { parsePagination, paginationMeta, parseSort, getDateOnly } = require('../../utils/helpers');
const logger = require('../../utils/logger');

/**
 * POST /bookings/holds - Create a temporary booking hold
 */
async function createHold(req, res, next) {
  try {
    const { machineId, slotDate, slotIndex } = req.body;
    const idempotencyKey = req.body.idempotencyKey || req.headers['x-idempotency-key'];
    const userId = req.user.id;

    const result = await bookingService.createHold(userId, machineId, slotDate, slotIndex, idempotencyKey);

    const statusCode = result.isIdempotent ? 200 : 201;
    res.status(statusCode).json(successResponse(result.booking, 'Booking hold created', {
      holdExpiresAt: result.booking.holdExpiresAt,
      isIdempotent: result.isIdempotent,
    }));
  } catch (error) {
    next(error);
  }
}

/**
 * POST /bookings/:id/confirm - Confirm a booking hold
 */
async function confirmBooking(req, res, next) {
  try {
    const idempotencyKey = req.body?.idempotencyKey || req.headers['x-idempotency-key'];
    const booking = await bookingService.confirmBooking(req.params.id, req.user.id, idempotencyKey);
    res.json(successResponse(booking, 'Booking confirmed'));
  } catch (error) {
    next(error);
  }
}

/**
 * POST /bookings/:id/cancel - Cancel a booking
 */
async function cancelBooking(req, res, next) {
  try {
    const isAdmin = ['admin', 'super_admin', 'operator'].includes(req.user.role);
    const booking = await bookingService.cancelBooking(
      req.params.id,
      req.user.id,
      req.body.reason,
      isAdmin
    );
    res.json(successResponse(booking, 'Booking cancelled'));
  } catch (error) {
    next(error);
  }
}

/**
 * POST /bookings/:id/complete - Mark booking as completed
 */
async function completeBooking(req, res, next) {
  try {
    const booking = await bookingService.completeBooking(req.params.id);
    res.json(successResponse(booking, 'Booking completed'));
  } catch (error) {
    next(error);
  }
}

/**
 * GET /bookings/:id - Get booking details
 */
async function getBooking(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const booking = await Booking.findById(req.params.id)
      .populate('userId', 'firstName lastName email')
      .populate('machineId', 'machineName machineId facilityName');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // Check access
    const isOwner = booking.userId._id.toString() === req.user.id;
    const isAdmin = ['admin', 'super_admin', 'operator'].includes(req.user.role);
    const isSameSociety = booking.societyId.toString() === req.user.societyId;

    if (!isOwner && !isAdmin && !isSameSociety) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    res.json(successResponse(booking));
  } catch (error) {
    next(error);
  }
}

/**
 * GET /bookings/my - Get current user's bookings
 */
async function getMyBookings(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const { page, limit, skip } = parsePagination(req.query);
    const sort = parseSort(req.query.sort);
    const filter = { userId: req.user.id };

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const [bookings, total, activeCount] = await Promise.all([
      Booking.find(filter)
        .populate('machineId', 'machineName machineId facilityName')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Booking.countDocuments(filter),
      Booking.countDocuments({
        userId: req.user.id,
        status: { $in: [BOOKING_STATUS.HOLD, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
      }),
    ]);

    res.json(successResponse(bookings, 'My bookings retrieved', {
      ...paginationMeta(total, page, limit),
      activeCount,
    }));
  } catch (error) {
    next(error);
  }
}

/**
 * GET /bookings - List all bookings (admin)
 */
async function listBookings(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const { page, limit, skip } = parsePagination(req.query);
    const sort = parseSort(req.query.sort);
    const filter = {};

    if (req.user.role === 'admin') {
      filter.societyId = req.user.societyId;
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.machineId) filter.machineId = req.query.machineId;
    if (req.query.userId) filter.userId = req.query.userId;
    if (req.query.date) {
      filter.slotDate = getDateOnly(req.query.date);
    }

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate('userId', 'firstName lastName email')
        .populate('machineId', 'machineName machineId facilityName')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Booking.countDocuments(filter),
    ]);

    res.json(successResponse(bookings, 'Bookings retrieved', paginationMeta(total, page, limit)));
  } catch (error) {
    next(error);
  }
}

/**
 * GET /bookings/availability/:machineId - Get availability for a machine
 */
async function getAvailability(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const { machineId } = req.params;
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({ success: false, message: 'Date query parameter is required' });
    }

    const slots = await bookingService.getAvailability(machineId, date);
    res.json(successResponse(slots, 'Availability retrieved'));
  } catch (error) {
    next(error);
  }
}

async function getMyActiveHold(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const hold = await bookingService.getMyActiveHold(req.user.id);
    res.json(successResponse(hold || null, hold ? 'Active hold retrieved' : 'No active hold'));
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createHold,
  confirmBooking,
  cancelBooking,
  completeBooking,
  getBooking,
  getMyBookings,
  getMyActiveHold,
  listBookings,
  getAvailability,
};
