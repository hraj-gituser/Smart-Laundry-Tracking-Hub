/**
 * @file BullMQ Job Processors
 */

const logger = require('../utils/logger');

async function holdExpirationProcessor(job) {
  const { bookingId } = job.data;
  logger.info(`Processing hold expiration for booking: ${bookingId}`);
  const bookingService = require('../modules/bookings/booking.service');
  await bookingService.expireHold(bookingId);
}

async function cycleCompletionProcessor(job) {
  const { bookingId } = job.data;
  logger.info(`Processing cycle completion for booking: ${bookingId}`);
  const bookingService = require('../modules/bookings/booking.service');
  await bookingService.completeBooking(bookingId);
}

async function cleanupProcessor(_job) {
  logger.info('Running cleanup job');
  const bookingService = require('../modules/bookings/booking.service');
  await bookingService.syncTimeBasedStatuses({ force: true });
}

async function bookingReminderProcessor(job) {
  const { bookingId, userId } = job.data;
  logger.info(`Sending booking reminder: booking=${bookingId} user=${userId}`);
  const notificationService = require('../modules/notifications/notification.service');
  const Booking = require('../modules/bookings/booking.model');
  const { formatIST } = require('../utils/helpers');
  const booking = await Booking.findById(bookingId);
  if (booking && booking.status === 'CONFIRMED') {
    await notificationService.createNotification(
      userId, booking.societyId, 'booking_reminder',
      'Upcoming Booking', `Your laundry booking starts at ${formatIST(booking.slotStart)}.`,
      { bookingId }
    );
  }
}

async function notificationProcessor(job) {
  const { userId, societyId, type, title, message, data } = job.data;
  const notificationService = require('../modules/notifications/notification.service');
  await notificationService.createNotification(userId, societyId, type, title, message, data);
}

module.exports = {
  holdExpirationProcessor,
  cycleCompletionProcessor,
  cleanupProcessor,
  bookingReminderProcessor,
  notificationProcessor,
};
