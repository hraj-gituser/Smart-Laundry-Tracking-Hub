/**
 * @file Booking Routes
 */

const { Router } = require('express');
const bookingController = require('./booking.controller');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { createHoldSchema, cancelBookingSchema, getAvailabilitySchema, listBookingsSchema } = require('./booking.validation');

const router = Router();

// All booking routes require authentication
router.use(authenticate);

// Resident routes
router.post('/holds', validate(createHoldSchema), bookingController.createHold);
router.post('/:id/confirm', bookingController.confirmBooking);
router.post('/:id/cancel', validate(cancelBookingSchema), bookingController.cancelBooking);
router.get('/my', bookingController.getMyBookings);
router.get('/my-active-hold', bookingController.getMyActiveHold);
router.get('/availability/:machineId', validate(getAvailabilitySchema), bookingController.getAvailability);
router.get('/:id', bookingController.getBooking);

// Admin/operator routes
router.get('/', authorize('admin', 'super_admin', 'operator'), validate(listBookingsSchema), bookingController.listBookings);
router.post('/:id/complete', authorize('admin', 'super_admin', 'operator'), bookingController.completeBooking);

module.exports = router;
