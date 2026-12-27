/**
 * @file Machine Service
 * @description Business logic for machine operations
 */

const Machine = require('./machine.model');
const MachineHistory = require('./machineHistory.model');
const Maintenance = require('../maintenance/maintenance.model');
const Booking = require('../bookings/booking.model');
const { getIO } = require('../../sockets');
const logger = require('../../utils/logger');
const { NotFoundError, ValidationError } = require('../../utils/errors');
const {
  MACHINE_STATUS,
  SOCKET_EVENTS,
  isValidMachineTransition,
  BOOKING_STATUS,
} = require('@smart-laundry/shared');

/**
 * Update machine status with validation of state transitions
 */
async function updateMachineStatus(machineId, newStatus, changedBy, reason = '') {
  const machine = await Machine.findById(machineId);
  if (!machine) throw new NotFoundError('Machine not found');

  const oldStatus = machine.status;

  if (oldStatus === newStatus) {
    return machine; // No change needed
  }

  if (!isValidMachineTransition(oldStatus, newStatus)) {
    throw new ValidationError(
      `Invalid status transition: ${oldStatus} → ${newStatus}`
    );
  }

  // Don't allow transition to AVAILABLE if there's an active booking
  if (newStatus === MACHINE_STATUS.AVAILABLE) {
    const activeBooking = await Booking.findOne({
      machineId: machine._id,
      status: BOOKING_STATUS.IN_PROGRESS,
    });
    if (activeBooking) {
      throw new ValidationError('Cannot set machine to AVAILABLE while a cycle is in progress');
    }

    // Close out any active maintenance window if an admin/operator explicitly overrides back to AVAILABLE
    const now = new Date();
    await Maintenance.updateMany(
      {
        machineId: machine._id,
        status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
        scheduledStart: { $lte: now },
        scheduledEnd: { $gt: now },
      },
      {
        $set: {
          status: 'COMPLETED',
          completedAt: now,
          resolution: reason || 'Resolved via status override',
        },
      }
    );
  }

  machine.status = newStatus;
  machine.lastStatusUpdate = new Date();

  if (newStatus === MACHINE_STATUS.AVAILABLE) {
    machine.currentCycleBookingId = null;
    machine.cycleStartTime = null;
    machine.expectedCompletionTime = null;
  }

  if (newStatus === MACHINE_STATUS.MAINTENANCE || newStatus === MACHINE_STATUS.OUT_OF_SERVICE) {
    machine.isAvailable = false;
  } else if (newStatus === MACHINE_STATUS.AVAILABLE) {
    machine.isAvailable = true;
  }

  await machine.save();

  // Record history
  await MachineHistory.create({
    machineId: machine._id,
    societyId: machine.societyId,
    previousStatus: oldStatus,
    newStatus,
    changedBy,
    reason,
    timestamp: new Date(),
  });

  // Emit socket event
  try {
    const io = getIO();
    if (io) {
      io.to(`society:${machine.societyId}`).emit(SOCKET_EVENTS.MACHINE_STATUS_CHANGED, {
        machineId: machine._id,
        machineIdentifier: machine.machineId,
        previousStatus: oldStatus,
        newStatus,
        lastStatusUpdate: machine.lastStatusUpdate,
      });
    }
  } catch (e) {
    logger.debug(`Socket emit failed: ${e.message}`);
  }

  logger.info(`Machine ${machine.machineId} status: ${oldStatus} → ${newStatus}`);
  return machine;
}

/**
 * Simulate machine cycle progress (for development without IoT hardware)
 */
async function simulateCycleProgress() {
  const machinesInUse = await Machine.find({ status: MACHINE_STATUS.IN_USE });

  for (const machine of machinesInUse) {
    if (!machine.cycleStartTime || !machine.expectedCompletionTime) continue;

    const now = new Date();
    const total = machine.expectedCompletionTime - machine.cycleStartTime;
    const elapsed = now - machine.cycleStartTime;
    const progress = Math.min(100, Math.round((elapsed / total) * 100));

    try {
      const io = getIO();
      if (io) {
        io.to(`society:${machine.societyId}`).emit(SOCKET_EVENTS.MACHINE_CYCLE_PROGRESS, {
          machineId: machine._id,
          machineIdentifier: machine.machineId,
          progress,
          cycleStartTime: machine.cycleStartTime,
          expectedCompletionTime: machine.expectedCompletionTime,
          remainingSeconds: Math.max(0, Math.round((machine.expectedCompletionTime - now) / 1000)),
        });
      }
    } catch (e) {
      logger.debug(`Cycle progress emit failed: ${e.message}`);
    }
  }
}

module.exports = {
  updateMachineStatus,
  simulateCycleProgress,
};
