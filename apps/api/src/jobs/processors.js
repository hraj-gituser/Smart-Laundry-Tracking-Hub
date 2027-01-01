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

/**
 * Evaluate repeated maintenance threshold (>2 schedules within 7 days)
 * via MongoDB aggregation pipeline and alert Super Admin sockets only.
 */
async function faultEvaluationProcessor(job) {
  const { societyId, machineId } = job.data || {};
  const analyticsService = require('../modules/analytics/analytics.service');
  const { getIO } = require('../sockets');
  const { SOCKET_EVENTS } = require('@smart-laundry/shared');

  const faultyMachines = await analyticsService.getFaultyMachines(societyId || null, 7, 3);
  const matching = machineId
    ? faultyMachines.filter((m) => m.machineId.toString() === machineId.toString())
    : faultyMachines;

  if (matching.length > 0) {
    try {
      const io = getIO();
      if (io) {
        io.to('role:super_admin').emit(SOCKET_EVENTS.MACHINE_FAULT_ALERT, {
          faultyMachines: matching,
          evaluatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      logger.debug(`Fault alert socket emit failed: ${err.message}`);
    }
  }
  return matching;
}

module.exports = {
  holdExpirationProcessor,
  cycleCompletionProcessor,
  cleanupProcessor,
  bookingReminderProcessor,
  notificationProcessor,
  faultEvaluationProcessor,
};
