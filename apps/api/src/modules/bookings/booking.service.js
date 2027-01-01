/**
 * @file Booking Service
 * @description Core booking business logic with multi-layer concurrency control:
 * 1. Redis SETNX for distributed fast coordination
 * 2. MongoDB unique compound partial index as durable protection
 * 3. BullMQ delayed jobs for hold expiration
 * 4. Idempotency keys for retry safety
 */

const Booking = require('./booking.model');
const IdempotencyKey = require('./idempotency.model');
const Machine = require('../machines/machine.model');
const MachineHistory = require('../machines/machineHistory.model');
const Society = require('../societies/society.model');
const Maintenance = require('../maintenance/maintenance.model');
const { getRedis } = require('../../config/redis');
const { holdExpirationQueue } = require('../../jobs/queues');
const { getIO } = require('../../sockets');
const notificationService = require('../notifications/notification.service');
const logger = require('../../utils/logger');
const { generateSlots, getDateOnly, formatIST, timeRangesOverlap } = require('../../utils/helpers');
const { ConflictError, NotFoundError, ValidationError, AppError } = require('../../utils/errors');
const {
  BOOKING_STATUS,
  MACHINE_STATUS,
  BOOKING_CONSTANTS,
  SOCKET_EVENTS,
  isValidBookingTransition,
} = require('@smart-laundry/shared');

const HOLD_EXPIRY_SECONDS = (BOOKING_CONSTANTS.HOLD_EXPIRY_MINUTES || 5) * 60;

/**
 * Create a temporary booking hold
 *
 * Concurrency strategy:
 * 1. Check idempotency key - return existing result if found
 * 2. Validate machine, slot, maintenance conflicts, user limits
 * 3. Redis SETNX for fast distributed coordination (TTL = 5 min)
 * 4. MongoDB insert with unique partial index as durable protection
 * 5. BullMQ delayed job for automatic hold expiration
 */
async function createHold(userId, machineId, slotDate, slotIndex, idempotencyKey) {
  const normalizedSlotDate = getDateOnly(slotDate);
  const now = new Date();

  // 1. Check idempotency key (supports both retry safety & fresh status lookup)
  if (idempotencyKey) {
    const existing = await IdempotencyKey.findOne({ key: idempotencyKey });
    if (existing) {
      if (existing.userId && existing.userId.toString() !== userId.toString()) {
        throw new ConflictError('Idempotency key belongs to another user');
      }
      logger.info(`Idempotency hit for key: ${idempotencyKey}`);
      if (existing.response?._id) {
        const latestBooking = await Booking.findById(existing.response._id)
          .populate('machineId', 'machineName machineId facilityName capacity societyId');
        if (latestBooking) {
          return { booking: latestBooking, isIdempotent: true };
        }
      }
      return { booking: existing.response, isIdempotent: true };
    }
  }

  // 2. Validate machine
  const machine = await Machine.findById(machineId);
  if (!machine) throw new NotFoundError('Machine not found');

  if ([MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE].includes(machine.status)) {
    throw new ValidationError(`Machine is currently ${machine.status} and cannot be booked`);
  }

  // 3. Validate society and generate 24-hour slots
  const society = await Society.findById(machine.societyId);
  if (!society) throw new NotFoundError('Society not found');

  const slots = generateSlots(slotDate);
  const targetSlot = slots.find((s) => s.index === slotIndex);

  if (!targetSlot) {
    throw new ValidationError(`Invalid slot index ${slotIndex}. Valid slots: 0-${slots.length - 1}`);
  }

  // 4. Check slot is in the future
  if (targetSlot.start <= now) {
    throw new ValidationError('Cannot book a time slot in the past');
  }

  // 5. Check advance booking limit (inclusive up to end of today + maxAdvanceDays in IST)
  const maxAdvanceDays = society.maxAdvanceBookingDays || BOOKING_CONSTANTS.MAX_ADVANCE_BOOKING_DAYS;
  const maxDate = new Date(now);
  maxDate.setDate(maxDate.getDate() + maxAdvanceDays);
  maxDate.setHours(23, 59, 59, 999);
  if (targetSlot.start > maxDate) {
    throw new ValidationError(`Cannot book more than ${maxAdvanceDays} days in advance`);
  }

  // 6. Recover existing active hold owned by this exact user for the same slot
  // (Prevents self-conflict on page refresh, network drop retries, or offline reconnect sync)
  const ownActiveHold = await Booking.findOne({
    userId,
    machineId: machine._id,
    slotDate: normalizedSlotDate,
    slotIndex,
    status: BOOKING_STATUS.HOLD,
    holdExpiresAt: { $gt: now },
  }).populate('machineId', 'machineName machineId facilityName capacity societyId');

  if (ownActiveHold) {
    logger.info(`Recovering active hold ${ownActiveHold._id} for user=${userId}`);
    return { booking: ownActiveHold, isIdempotent: true };
  }

  // 6b. Check maintenance conflicts
  const maintenanceConflict = await Maintenance.findOne({
    machineId: machine._id,
    status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    scheduledStart: { $lt: targetSlot.end },
    scheduledEnd: { $gt: targetSlot.start },
  });

  if (maintenanceConflict) {
    throw new ConflictError('This time slot conflicts with scheduled maintenance');
  }

  // 7. Check user active booking limit
  const activeBookings = await Booking.countDocuments({
    userId,
    status: { $in: [BOOKING_STATUS.HOLD, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
  });

  if (activeBookings >= BOOKING_CONSTANTS.MAX_ACTIVE_BOOKINGS_PER_USER) {
    throw new ValidationError(
      `You already have ${activeBookings} active bookings. Maximum allowed: ${BOOKING_CONSTANTS.MAX_ACTIVE_BOOKINGS_PER_USER}`
    );
  }

  // 8. Redis SETNX for fast distributed coordination
  const slotDateStr = normalizedSlotDate.toISOString().split('T')[0];
  const redisKey = `hold:${machineId}:${slotDateStr}:${slotIndex}`;
  const redis = getRedis();

  let redisLockAcquired = false;
  if (redis) {
    const result = await redis.set(redisKey, 'pending', 'EX', HOLD_EXPIRY_SECONDS, 'NX');
    if (!result) {
      // Double-check if the holder is the same user (race between concurrent client requests)
      const raceOwnHold = await Booking.findOne({
        userId,
        machineId: machine._id,
        slotDate: normalizedSlotDate,
        slotIndex,
        status: BOOKING_STATUS.HOLD,
        holdExpiresAt: { $gt: new Date() },
      }).populate('machineId', 'machineName machineId facilityName capacity societyId');
      if (raceOwnHold) {
        return { booking: raceOwnHold, isIdempotent: true };
      }
      throw new ConflictError('This time slot is already held or booked by another user');
    }
    redisLockAcquired = true;
  }

  try {
    // 9. MongoDB insert - unique partial index is the DURABLE protection
    const holdExpiresAt = new Date(Date.now() + HOLD_EXPIRY_SECONDS * 1000);

    const booking = new Booking({
      userId,
      machineId: machine._id,
      societyId: machine.societyId,
      slotDate: normalizedSlotDate,
      slotIndex,
      slotStart: targetSlot.start,
      slotEnd: targetSlot.end,
      status: BOOKING_STATUS.HOLD,
      holdExpiresAt,
      idempotencyKey: idempotencyKey || undefined,
    });

    await booking.save();
    await booking.populate('machineId', 'machineName machineId facilityName capacity societyId');

    // 10. Update Redis key with booking ID
    if (redis && redisLockAcquired) {
      await redis.set(redisKey, booking._id.toString(), 'EX', HOLD_EXPIRY_SECONDS);
    }

    // 11. Schedule BullMQ hold expiration job
    try {
      await holdExpirationQueue.add(
        'expire-hold',
        { bookingId: booking._id.toString() },
        {
          delay: HOLD_EXPIRY_SECONDS * 1000,
          removeOnComplete: true,
          removeOnFail: false,
          jobId: `hold-expiry-${booking._id}`,
        }
      );
    } catch (jobErr) {
      logger.warn(`Failed to schedule hold expiration job: ${jobErr.message}`);
      // Hold will still expire via periodic cleanup
    }

    // 12. Store idempotency record
    if (idempotencyKey) {
      try {
        await IdempotencyKey.create({
          key: idempotencyKey,
          userId,
          response: booking.toObject(),
          statusCode: 201,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
      } catch (idemErr) {
        if (idemErr.code !== 11000) throw idemErr;
      }
    }

    // 13. Emit socket event
    emitBookingEvent(SOCKET_EVENTS.BOOKING_CREATED, booking);

    logger.info(`Hold created: booking=${booking._id} machine=${machineId} slot=${slotDateStr}:${slotIndex}`);

    return { booking, isIdempotent: false };
  } catch (error) {
    // Release Redis lock on failure
    if (redis && redisLockAcquired) {
      await redis.del(redisKey).catch(() => {});
    }

    // Handle MongoDB duplicate key error (concurrent request slipped past Redis)
    if (error.code === 11000) {
      if (idempotencyKey) {
        const existingIdem = await IdempotencyKey.findOne({ key: idempotencyKey, userId });
        if (existingIdem?.response?._id) {
          const replayBooking = await Booking.findById(existingIdem.response._id)
            .populate('machineId', 'machineName machineId facilityName capacity societyId');
          if (replayBooking) return { booking: replayBooking, isIdempotent: true };
        }
      }
      const concurrentOwnHold = await Booking.findOne({
        userId,
        machineId: machine._id,
        slotDate: normalizedSlotDate,
        slotIndex,
        status: BOOKING_STATUS.HOLD,
        holdExpiresAt: { $gt: new Date() },
      }).populate('machineId', 'machineName machineId facilityName capacity societyId');
      if (concurrentOwnHold) {
        return { booking: concurrentOwnHold, isIdempotent: true };
      }
      throw new ConflictError('This time slot is already booked');
    }

    throw error;
  }
}

/**
 * Confirm a booking hold before it expires
 */
async function confirmBooking(bookingId, userId, idempotencyKey = null) {
  if (idempotencyKey) {
    const existingIdem = await IdempotencyKey.findOne({ key: idempotencyKey, userId });
    if (existingIdem?.response?._id) {
      const confirmedReplay = await Booking.findById(existingIdem.response._id)
        .populate('machineId', 'machineName machineId facilityName capacity societyId');
      if (confirmedReplay) return confirmedReplay;
    }
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) throw new NotFoundError('Booking not found');

  if (booking.userId.toString() !== userId.toString()) {
    throw new ValidationError('You can only confirm your own bookings');
  }

  // Allow idempotent replay when confirmation already succeeded (e.g. offline retry after network drop)
  if (idempotencyKey && booking.status === BOOKING_STATUS.CONFIRMED) {
    await booking.populate('machineId', 'machineName machineId facilityName capacity societyId');
    return booking;
  }

  if (booking.status !== BOOKING_STATUS.HOLD) {
    throw new ValidationError(`Cannot confirm booking with status ${booking.status}`);
  }

  if (new Date() > booking.holdExpiresAt) {
    // Auto-expire it
    booking.status = BOOKING_STATUS.EXPIRED;
    await booking.save();
    releaseRedisHold(booking);
    throw new ValidationError('Booking hold has expired');
  }

  booking.status = BOOKING_STATUS.CONFIRMED;
  booking.confirmedAt = new Date();
  await booking.save();
  await booking.populate('machineId', 'machineName machineId facilityName capacity societyId');

  if (idempotencyKey) {
    try {
      await IdempotencyKey.create({
        key: idempotencyKey,
        userId,
        response: booking.toObject(),
        statusCode: 200,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
    } catch (idemErr) {
      if (idemErr.code !== 11000) throw idemErr;
    }
  }

  // Release Redis hold key (database constraint is now the authority)
  releaseRedisHold(booking);

  // Remove BullMQ expiration job
  try {
    const job = await holdExpirationQueue.getJob(`hold-expiry-${booking._id}`);
    if (job) await job.remove();
  } catch (e) {
    logger.debug(`Could not remove hold expiration job: ${e.message}`);
  }

  // Send notification
  await notificationService.createNotification(
    booking.userId,
    booking.societyId,
    'booking_confirmed',
    'Booking Confirmed',
    `Your booking for slot ${formatIST(booking.slotStart)} has been confirmed.`,
    { bookingId: booking._id }
  );

  emitBookingEvent(SOCKET_EVENTS.BOOKING_CONFIRMED, booking);

  logger.info(`Booking confirmed: ${bookingId}`);
  return booking;
}

/**
 * Retrieve the user's current active unexpired hold
 */
async function getMyActiveHold(userId) {
  return Booking.findOne({
    userId,
    status: BOOKING_STATUS.HOLD,
    holdExpiresAt: { $gt: new Date() },
  })
    .populate('machineId', 'machineName machineId facilityName capacity societyId')
    .sort({ createdAt: -1 });
}

/**
 * Cancel a booking
 */
async function cancelBooking(bookingId, userId, reason, isAdmin = false) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new NotFoundError('Booking not found');

  if (!isAdmin && booking.userId.toString() !== userId.toString()) {
    throw new ValidationError('You can only cancel your own bookings');
  }

  if (![BOOKING_STATUS.HOLD, BOOKING_STATUS.CONFIRMED].includes(booking.status)) {
    throw new ValidationError(`Cannot cancel booking with status ${booking.status}`);
  }

  booking.status = BOOKING_STATUS.CANCELLED;
  booking.cancelledAt = new Date();
  booking.cancelReason = reason || 'Cancelled by user';
  await booking.save();

  releaseRedisHold(booking);

  const now = new Date();
  const machine = await Machine.findById(booking.machineId);
  const wasActiveCycleForBooking =
    machine &&
    machine.status === MACHINE_STATUS.IN_USE &&
    machine.currentCycleBookingId &&
    machine.currentCycleBookingId.toString() === booking._id.toString();

  if (wasActiveCycleForBooking) {
    const activeMaintenance = await Maintenance.findOne({
      machineId: machine._id,
      status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
      scheduledStart: { $lte: now },
      scheduledEnd: { $gt: now },
    });

    const nextStatus = activeMaintenance ? MACHINE_STATUS.MAINTENANCE : MACHINE_STATUS.AVAILABLE;
    machine.status = nextStatus;
    machine.isAvailable = nextStatus === MACHINE_STATUS.AVAILABLE;
    machine.currentCycleBookingId = null;
    machine.cycleStartTime = null;
    machine.expectedCompletionTime = null;
    machine.lastStatusUpdate = now;
    await machine.save();

    if (activeMaintenance && activeMaintenance.status === 'SCHEDULED') {
      activeMaintenance.status = 'IN_PROGRESS';
      await activeMaintenance.save();
    }

    await MachineHistory.create({
      machineId: machine._id,
      societyId: machine.societyId,
      previousStatus: MACHINE_STATUS.IN_USE,
      newStatus: nextStatus,
      changedBy: userId,
      reason: `Booking ${booking._id} cancelled`,
      timestamp: now,
    });

    emitMachineStatusEvent(booking.societyId, booking.machineId, MACHINE_STATUS.IN_USE, nextStatus);
  }

  await notificationService.createNotification(
    booking.userId,
    booking.societyId,
    'booking_cancelled',
    'Booking Cancelled',
    `Your booking for ${formatIST(booking.slotStart)} has been cancelled.`,
    { bookingId: booking._id, reason }
  );

  emitBookingEvent(SOCKET_EVENTS.BOOKING_CANCELLED, booking);

  logger.info(`Booking cancelled: ${bookingId} reason: ${reason}`);
  return booking;
}

/**
 * Expire a booking hold (called by BullMQ worker)
 */
async function expireHold(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    logger.warn(`Hold expiry: booking ${bookingId} not found`);
    return null;
  }

  if (booking.status !== BOOKING_STATUS.HOLD) {
    logger.debug(`Hold expiry: booking ${bookingId} is ${booking.status}, skipping`);
    return booking;
  }

  booking.status = BOOKING_STATUS.EXPIRED;
  await booking.save();

  releaseRedisHold(booking);

  await notificationService.createNotification(
    booking.userId,
    booking.societyId,
    'hold_expired',
    'Booking Hold Expired',
    `Your booking hold for ${formatIST(booking.slotStart)} has expired.`,
    { bookingId: booking._id }
  );

  emitBookingEvent(SOCKET_EVENTS.BOOKING_HOLD_EXPIRED, booking);

  logger.info(`Hold expired: ${bookingId}`);
  return booking;
}

/**
 * Start a confirmed booking (transition to IN_PROGRESS)
 */
async function startBooking(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new NotFoundError('Booking not found');

  if (booking.status !== BOOKING_STATUS.CONFIRMED) {
    throw new ValidationError(`Cannot start booking with status ${booking.status}`);
  }

  booking.status = BOOKING_STATUS.IN_PROGRESS;
  booking.startedAt = new Date();
  await booking.save();

  // Update machine status
  await Machine.findByIdAndUpdate(booking.machineId, {
    $set: {
      status: MACHINE_STATUS.IN_USE,
      currentCycleBookingId: booking._id,
      cycleStartTime: booking.startedAt,
      expectedCompletionTime: booking.slotEnd,
      lastStatusUpdate: new Date(),
    },
  });

  await MachineHistory.create({
    machineId: booking.machineId,
    societyId: booking.societyId,
    previousStatus: MACHINE_STATUS.AVAILABLE,
    newStatus: MACHINE_STATUS.IN_USE,
    reason: `Booking ${booking._id} started`,
    timestamp: new Date(),
  });

  await notificationService.createNotification(
    booking.userId,
    booking.societyId,
    'cycle_started',
    'Cycle Started',
    `Your laundry cycle has started. Expected completion: ${formatIST(booking.slotEnd)}`,
    { bookingId: booking._id }
  );

  emitBookingEvent(SOCKET_EVENTS.BOOKING_STARTED, booking);
  emitMachineStatusEvent(booking.societyId, booking.machineId, MACHINE_STATUS.AVAILABLE, MACHINE_STATUS.IN_USE);

  logger.info(`Booking started: ${bookingId}`);
  return booking;
}

/**
 * Complete a booking (transition to COMPLETED)
 */
async function completeBooking(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new NotFoundError('Booking not found');

  if (booking.status !== BOOKING_STATUS.IN_PROGRESS) {
    throw new ValidationError(`Cannot complete booking with status ${booking.status}`);
  }

  booking.status = BOOKING_STATUS.COMPLETED;
  booking.completedAt = new Date();
  await booking.save();

  const now = new Date();
  const machine = await Machine.findById(booking.machineId);

  // Check maintenance
  const activeMaintenance = await Maintenance.findOne({
    machineId: booking.machineId,
    status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    scheduledStart: { $lte: now },
    scheduledEnd: { $gt: now },
  });

  let newMachineStatus = MACHINE_STATUS.AVAILABLE;
  if (machine && machine.status === MACHINE_STATUS.OUT_OF_SERVICE) {
    newMachineStatus = MACHINE_STATUS.OUT_OF_SERVICE;
  } else if (activeMaintenance) {
    newMachineStatus = MACHINE_STATUS.MAINTENANCE;
    if (activeMaintenance.status === 'SCHEDULED') {
      activeMaintenance.status = 'IN_PROGRESS';
      await activeMaintenance.save();
    }
  }

  await Machine.findByIdAndUpdate(booking.machineId, {
    $set: {
      status: newMachineStatus,
      isAvailable: newMachineStatus === MACHINE_STATUS.AVAILABLE,
      currentCycleBookingId: null,
      cycleStartTime: null,
      expectedCompletionTime: null,
      lastStatusUpdate: now,
    },
  });

  await MachineHistory.create({
    machineId: booking.machineId,
    societyId: booking.societyId,
    previousStatus: MACHINE_STATUS.IN_USE,
    newStatus: newMachineStatus,
    reason: `Booking ${booking._id} completed`,
    timestamp: new Date(),
  });

  await notificationService.createNotification(
    booking.userId,
    booking.societyId,
    'cycle_completed',
    'Cycle Completed',
    'Your laundry cycle has been completed. Please collect your clothes.',
    { bookingId: booking._id }
  );

  emitBookingEvent(SOCKET_EVENTS.BOOKING_COMPLETED, booking);
  emitMachineStatusEvent(booking.societyId, booking.machineId, MACHINE_STATUS.IN_USE, newMachineStatus);

  logger.info(`Booking completed: ${bookingId}`);
  return booking;
}

/**
 * Get available slots for a machine on a given date
 */
async function getAvailability(machineId, date) {
  const machine = await Machine.findById(machineId);
  if (!machine) throw new NotFoundError('Machine not found');

  const slotDate = getDateOnly(date);
  const slots = generateSlots(slotDate);

  // Get active bookings for this machine on this date
  const activeBookings = await Booking.find({
    machineId: machine._id,
    slotDate,
    status: { $in: [BOOKING_STATUS.HOLD, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
  });

  // Get maintenance windows
  const dayStart = slots[0]?.start || slotDate;
  const dayEnd = slots[slots.length - 1]?.end || new Date(slotDate.getTime() + 24 * 60 * 60 * 1000);

  const maintenanceWindows = await Maintenance.find({
    machineId: machine._id,
    status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    scheduledStart: { $lt: dayEnd },
    scheduledEnd: { $gt: dayStart },
  });

  const now = new Date();

  return slots.map((slot) => {
    const booking = activeBookings.find((b) => b.slotIndex === slot.index);
    const maintenanceConflict = maintenanceWindows.find((m) =>
      timeRangesOverlap(slot.start, slot.end, m.scheduledStart, m.scheduledEnd)
    );

    let status = 'available';
    let bookingInfo = null;

    if (slot.start < now) {
      status = 'past';
    } else if (maintenanceConflict) {
      status = 'maintenance';
    } else if (booking) {
      status = booking.status === BOOKING_STATUS.HOLD ? 'held' : 'booked';
      bookingInfo = {
        bookingId: booking._id,
        status: booking.status,
        userId: booking.userId,
      };
    } else if ([MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE].includes(machine.status)) {
      status = 'unavailable';
    }

    return {
      index: slot.index,
      start: slot.start,
      end: slot.end,
      label: slot.label,
      status,
      booking: bookingInfo,
    };
  });
}

/**
 * Clean up expired holds (periodic job)
 */
async function cleanupExpiredHolds() {
  const expired = await Booking.find({
    status: BOOKING_STATUS.HOLD,
    holdExpiresAt: { $lt: new Date() },
  });

  let count = 0;
  for (const booking of expired) {
    try {
      await expireHold(booking._id);
      count++;
    } catch (e) {
      logger.error(`Error expiring hold ${booking._id}: ${e.message}`);
    }
  }

  if (count > 0) {
    logger.info(`Cleaned up ${count} expired holds`);
  }
  return count;
}

/**
 * Auto-start bookings whose slot time has arrived
 */
async function autoStartBookings() {
  const now = new Date();
  const bookingsToStart = await Booking.find({
    status: BOOKING_STATUS.CONFIRMED,
    slotStart: { $lte: now },
    slotEnd: { $gt: now },
  });

  for (const booking of bookingsToStart) {
    try {
      await startBooking(booking._id);
    } catch (e) {
      logger.error(`Error auto-starting booking ${booking._id}: ${e.message}`);
    }
  }

  return bookingsToStart.length;
}

/**
 * Auto-complete bookings whose slot time has passed
 */
async function autoCompleteBookings() {
  const now = new Date();
  const bookingsToComplete = await Booking.find({
    status: { $in: [BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.CONFIRMED] },
    slotEnd: { $lte: now },
  });

  for (const booking of bookingsToComplete) {
    try {
      if (booking.status === BOOKING_STATUS.CONFIRMED) {
        booking.status = BOOKING_STATUS.IN_PROGRESS;
        booking.startedAt = booking.slotStart;
        await booking.save();
      }
      await completeBooking(booking._id);
    } catch (e) {
      logger.error(`Error auto-completing booking ${booking._id}: ${e.message}`);
    }
  }

  return bookingsToComplete.length;
}

let lastSyncTime = 0;
let activeSyncPromise = null;

/**
 * Synchronize all time-driven transitions (expired holds, scheduled maintenance,
 * active cycles, and completed bookings) with throttling for read paths.
 */
async function syncTimeBasedStatuses({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastSyncTime < 5000) {
    return activeSyncPromise || null;
  }
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    try {
      const maintenanceService = require('../maintenance/maintenance.service');
      await cleanupExpiredHolds();
      await maintenanceService.syncScheduledMaintenance();
      await autoStartBookings();
      await autoCompleteBookings();
      lastSyncTime = Date.now();
    } catch (err) {
      logger.warn(`Time-based status sync warning: ${err.message}`);
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

// ─── Helpers ─────────────────────────────────────────────────

async function releaseRedisHold(booking) {
  try {
    const redis = getRedis();
    if (!redis) return;
    const slotDateStr = getDateOnly(booking.slotDate).toISOString().split('T')[0];
    const redisKey = `hold:${booking.machineId}:${slotDateStr}:${booking.slotIndex}`;
    await redis.del(redisKey);
  } catch (e) {
    logger.warn(`Failed to release Redis hold: ${e.message}`);
  }
}

function emitBookingEvent(event, booking) {
  try {
    const io = getIO();
    if (io) {
      io.to(`society:${booking.societyId}`).emit(event, {
        bookingId: booking._id,
        machineId: booking.machineId,
        slotDate: booking.slotDate,
        slotIndex: booking.slotIndex,
        status: booking.status,
        userId: booking.userId,
      });
    }
  } catch (e) {
    logger.debug(`Socket emit failed: ${e.message}`);
  }
}

function emitMachineStatusEvent(societyId, machineId, previousStatus, newStatus) {
  try {
    const io = getIO();
    if (io) {
      io.to(`society:${societyId}`).emit(SOCKET_EVENTS.MACHINE_STATUS_CHANGED, {
        machineId,
        previousStatus,
        newStatus,
        lastStatusUpdate: new Date(),
      });
    }
  } catch (e) {
    logger.debug(`Machine status socket emit failed: ${e.message}`);
  }
}

module.exports = {
  createHold,
  confirmBooking,
  cancelBooking,
  expireHold,
  startBooking,
  completeBooking,
  getMyActiveHold,
  getAvailability,
  cleanupExpiredHolds,
  autoStartBookings,
  autoCompleteBookings,
  syncTimeBasedStatuses,
};
