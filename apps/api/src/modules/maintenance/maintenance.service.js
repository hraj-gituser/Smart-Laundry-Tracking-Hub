/**
 * @file Maintenance Service
 * @description Time-based synchronization for scheduled maintenance windows
 */

const Maintenance = require('./maintenance.model');
const Machine = require('../machines/machine.model');
const MachineHistory = require('../machines/machineHistory.model');
const Booking = require('../bookings/booking.model');
const { getIO } = require('../../sockets');
const logger = require('../../utils/logger');
const { MACHINE_STATUS, BOOKING_STATUS, SOCKET_EVENTS } = require('@smart-laundry/shared');

function emitMaintenanceAndMachineEvents(societyId, ticket, machine, previousStatus) {
  try {
    const io = getIO();
    if (!io) return;
    io.to(`society:${societyId}`).emit('maintenance:updated', {
      ticketId: ticket._id,
      machineId: ticket.machineId,
      status: ticket.status,
    });
    if (machine && previousStatus && previousStatus !== machine.status) {
      io.to(`society:${societyId}`).emit(SOCKET_EVENTS.MACHINE_STATUS_CHANGED, {
        machineId: machine._id,
        machineIdentifier: machine.machineId,
        previousStatus,
        newStatus: machine.status,
        lastStatusUpdate: machine.lastStatusUpdate,
      });
    }
  } catch (e) {
    logger.debug(`Maintenance socket emit failed: ${e.message}`);
  }
}

/**
 * Automatically start due maintenance windows and complete expired ones
 */
async function syncScheduledMaintenance() {
  const now = new Date();
  let startedCount = 0;
  let completedCount = 0;

  // 1. Transition SCHEDULED -> IN_PROGRESS and heal any active IN_PROGRESS windows whose machine drifted
  const activeWindows = await Maintenance.find({
    status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    scheduledStart: { $lte: now },
    scheduledEnd: { $gt: now },
  });

  for (const ticket of activeWindows) {
    try {
      const wasScheduled = ticket.status === 'SCHEDULED';
      if (wasScheduled) {
        ticket.status = 'IN_PROGRESS';
        await ticket.save();
        startedCount++;
      }

      const machine = await Machine.findById(ticket.machineId);
      let prevStatus = null;
      if (machine) {
        let shouldSetMaintenance = false;

        if (![MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE, MACHINE_STATUS.IN_USE].includes(machine.status)) {
          shouldSetMaintenance = true;
        } else if (machine.status === MACHINE_STATUS.IN_USE) {
          const activeBooking = await Booking.findOne({
            machineId: machine._id,
            status: BOOKING_STATUS.IN_PROGRESS,
          });
          if (!activeBooking) {
            shouldSetMaintenance = true;
          }
        } else if (machine.status === MACHINE_STATUS.MAINTENANCE && machine.isAvailable !== false) {
          machine.isAvailable = false;
          await machine.save();
        }

        if (shouldSetMaintenance) {
          prevStatus = machine.status;
          machine.status = MACHINE_STATUS.MAINTENANCE;
          machine.isAvailable = false;
          machine.currentCycleBookingId = null;
          machine.cycleStartTime = null;
          machine.expectedCompletionTime = null;
          machine.lastStatusUpdate = now;
          await machine.save();

          await MachineHistory.create({
            machineId: machine._id,
            societyId: machine.societyId,
            previousStatus: prevStatus,
            newStatus: MACHINE_STATUS.MAINTENANCE,
            reason: `Scheduled maintenance active: ${ticket.title}`,
            timestamp: now,
          });
        }
      }

      if (wasScheduled || prevStatus) {
        emitMaintenanceAndMachineEvents(ticket.societyId, ticket, machine, prevStatus);
      }
    } catch (err) {
      logger.error(`Error syncing active maintenance ${ticket._id}: ${err.message}`);
    }
  }

  // 2. Transition SCHEDULED/IN_PROGRESS -> COMPLETED when scheduledEnd <= now
  const toComplete = await Maintenance.find({
    status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    scheduledEnd: { $lte: now },
  });

  for (const ticket of toComplete) {
    try {
      ticket.status = 'COMPLETED';
      ticket.completedAt = ticket.scheduledEnd || now;
      if (!ticket.resolution) {
        ticket.resolution = 'Automatically completed after scheduled maintenance window';
      }
      await ticket.save();

      const machine = await Machine.findById(ticket.machineId);
      let prevStatus = null;
      if (machine && machine.status === MACHINE_STATUS.MAINTENANCE) {
        const [otherActiveMaint, activeBooking] = await Promise.all([
          Maintenance.findOne({
            _id: { $ne: ticket._id },
            machineId: machine._id,
            status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
            scheduledStart: { $lte: now },
            scheduledEnd: { $gt: now },
          }),
          Booking.findOne({
            machineId: machine._id,
            status: BOOKING_STATUS.IN_PROGRESS,
          }),
        ]);

        if (!otherActiveMaint && !activeBooking) {
          prevStatus = machine.status;
          machine.status = MACHINE_STATUS.AVAILABLE;
          machine.isAvailable = true;
          machine.lastStatusUpdate = now;
          await machine.save();

          await MachineHistory.create({
            machineId: machine._id,
            societyId: machine.societyId,
            previousStatus: prevStatus,
            newStatus: MACHINE_STATUS.AVAILABLE,
            reason: `Scheduled maintenance completed: ${ticket.title}`,
            timestamp: now,
          });
        }
      }

      emitMaintenanceAndMachineEvents(ticket.societyId, ticket, machine, prevStatus);
      completedCount++;
    } catch (err) {
      logger.error(`Error auto-completing maintenance ${ticket._id}: ${err.message}`);
    }
  }

  return { startedCount, completedCount };
}

module.exports = {
  syncScheduledMaintenance,
};
