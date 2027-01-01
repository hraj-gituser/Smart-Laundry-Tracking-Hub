/**
 * @file Maintenance Controller
 */

const Maintenance = require('./maintenance.model');
const Machine = require('../machines/machine.model');
const Booking = require('../bookings/booking.model');
const machineService = require('../machines/machine.service');
const bookingService = require('../bookings/booking.service');
const { faultEvaluationQueue } = require('../../jobs/queues');
const { faultEvaluationProcessor } = require('../../jobs/processors');
const { getIO } = require('../../sockets');
const { successResponse, MACHINE_STATUS, BOOKING_STATUS } = require('@smart-laundry/shared');
const { parsePagination, paginationMeta } = require('../../utils/helpers');
const logger = require('../../utils/logger');

function emitMaintenanceSocket(societyId, eventName, payload) {
  try {
    const io = getIO();
    if (io && societyId) {
      io.to(`society:${societyId}`).emit(eventName, payload);
    }
  } catch (e) {
    logger.debug(`Maintenance socket emit failed: ${e.message}`);
  }
}

async function listMaintenance(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses({ force: true });
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === 'admin' || req.user.role === 'operator') {
      filter.societyId = req.user.societyId;
    } else if (req.user.role === 'maintenance') {
      if (req.user.societyId) {
        filter.societyId = req.user.societyId;
      }
      filter.$or = [{ assignedTo: req.user.id }, { assignedTo: null }, { assignedTo: { $exists: false } }];
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.machineId) filter.machineId = req.query.machineId;
    if (req.query.priority) filter.priority = req.query.priority;

    const [tickets, total] = await Promise.all([
      Maintenance.find(filter)
        .populate('machineId', 'machineName machineId facilityName status')
        .populate('assignedTo', 'firstName lastName')
        .populate('reportedBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Maintenance.countDocuments(filter),
    ]);

    res.json(successResponse(tickets, 'Maintenance tickets retrieved', paginationMeta(total, page, limit)));
  } catch (error) {
    next(error);
  }
}

async function createMaintenance(req, res, next) {
  try {
    const now = new Date();
    const startDate = new Date(req.body.scheduledStart);
    const endDate = new Date(req.body.scheduledEnd);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid maintenance start or end date' });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ success: false, message: 'Scheduled end time must be after start time' });
    }
    if (endDate <= now) {
      return res.status(400).json({ success: false, message: 'Scheduled end time must be in the future' });
    }

    const data = {
      ...req.body,
      scheduledStart: startDate,
      scheduledEnd: endDate,
      reportedBy: req.user.id,
    };

    const machine = await Machine.findById(data.machineId);
    if (!machine) {
      return res.status(404).json({ success: false, message: 'Target machine not found' });
    }

    if (
      req.user.role !== 'super_admin' &&
      req.user.societyId &&
      machine.societyId.toString() !== req.user.societyId.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Access denied for this society machine' });
    }

    if (req.user.role !== 'super_admin' && req.user.societyId) {
      data.societyId = req.user.societyId;
    } else if (!data.societyId) {
      data.societyId = machine.societyId;
    }

    const isActiveNow = startDate <= now && endDate > now;
    if (isActiveNow) {
      data.status = 'IN_PROGRESS';
    }

    // Check for booking conflicts
    const conflictingBookings = await Booking.find({
      machineId: data.machineId,
      status: { $in: [BOOKING_STATUS.HOLD, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
      slotStart: { $lt: endDate },
      slotEnd: { $gt: startDate },
    });

    if (conflictingBookings.length > 0) {
      // Don't auto-cancel, just warn
      data.bookingConflicts = conflictingBookings.map((b) => ({
        bookingId: b._id,
        slotStart: b.slotStart,
        slotEnd: b.slotEnd,
        userId: b.userId,
      }));
    }

    const ticket = await Maintenance.create(data);

    // Update machine status if maintenance is active right now
    if (isActiveNow && ![MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE].includes(machine.status)) {
      try {
        await machineService.updateMachineStatus(
          data.machineId,
          MACHINE_STATUS.MAINTENANCE,
          req.user.id,
          `Maintenance: ${data.title}`
        );
      } catch (e) {
        logger.warn(`Could not update machine status: ${e.message}`);
      }
    }

    emitMaintenanceSocket(ticket.societyId, 'maintenance:updated', {
      ticketId: ticket._id,
      machineId: ticket.machineId,
      status: ticket.status,
    });

    // Enqueue BullMQ async fault-threshold evaluation (fallback in-process when Redis/worker unavailable)
    faultEvaluationQueue
      .add('evaluate-faults', { societyId: ticket.societyId.toString(), machineId: ticket.machineId.toString() })
      .then((queued) => {
        if (!queued) {
          return faultEvaluationProcessor({
            data: { societyId: ticket.societyId.toString(), machineId: ticket.machineId.toString() },
          });
        }
        return null;
      })
      .catch((err) => logger.debug(`Fault evaluation enqueue skipped: ${err.message}`));

    const response = ticket.toObject();
    if (data.bookingConflicts) {
      response.bookingConflicts = data.bookingConflicts;
    }

    res.status(201).json(successResponse(response, 'Maintenance ticket created'));
  } catch (error) {
    next(error);
  }
}

async function getMaintenance(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses({ force: true });
    const ticket = await Maintenance.findById(req.params.id)
      .populate('machineId', 'machineName machineId facilityName status')
      .populate('assignedTo', 'firstName lastName')
      .populate('reportedBy', 'firstName lastName');

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Maintenance ticket not found' });
    }

    if (
      req.user.role !== 'super_admin' &&
      req.user.societyId &&
      ticket.societyId.toString() !== req.user.societyId.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    res.json(successResponse(ticket));
  } catch (error) {
    next(error);
  }
}

async function updateMaintenance(req, res, next) {
  try {
    const existing = await Maintenance.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Maintenance ticket not found' });
    }

    if (
      req.user.role !== 'super_admin' &&
      req.user.societyId &&
      existing.societyId.toString() !== req.user.societyId.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const updates = { ...req.body };
    const nextStart = updates.scheduledStart ? new Date(updates.scheduledStart) : existing.scheduledStart;
    const nextEnd = updates.scheduledEnd ? new Date(updates.scheduledEnd) : existing.scheduledEnd;
    if (nextStart && nextEnd && nextEnd <= nextStart) {
      return res.status(400).json({ success: false, message: 'Scheduled end time must be after start time' });
    }

    if (updates.status === 'COMPLETED' && !updates.completedAt) {
      updates.completedAt = new Date();
    }

    const ticket = await Maintenance.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    const now = new Date();

    // Sync machine status when ticket transitions
    if (updates.status === 'COMPLETED' || updates.status === 'CANCELLED') {
      const [otherActiveMaint, activeBooking, machine] = await Promise.all([
        Maintenance.findOne({
          _id: { $ne: ticket._id },
          machineId: ticket.machineId,
          status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
          scheduledStart: { $lte: now },
          scheduledEnd: { $gt: now },
        }),
        Booking.findOne({
          machineId: ticket.machineId,
          status: BOOKING_STATUS.IN_PROGRESS,
        }),
        Machine.findById(ticket.machineId),
      ]);

      if (
        machine &&
        machine.status === MACHINE_STATUS.MAINTENANCE &&
        !otherActiveMaint &&
        !activeBooking
      ) {
        try {
          await machineService.updateMachineStatus(
            ticket.machineId,
            MACHINE_STATUS.AVAILABLE,
            req.user.id,
            `Maintenance ${updates.status.toLowerCase()}: ${ticket.title}`
          );
        } catch (e) {
          logger.warn(`Could not restore machine status: ${e.message}`);
        }
      }
    } else if (
      updates.status === 'IN_PROGRESS' ||
      (ticket.status !== 'COMPLETED' &&
        ticket.status !== 'CANCELLED' &&
        ticket.scheduledStart <= now &&
        ticket.scheduledEnd > now)
    ) {
      const machine = await Machine.findById(ticket.machineId);
      if (machine && ![MACHINE_STATUS.MAINTENANCE, MACHINE_STATUS.OUT_OF_SERVICE, MACHINE_STATUS.IN_USE].includes(machine.status)) {
        try {
          await machineService.updateMachineStatus(
            ticket.machineId,
            MACHINE_STATUS.MAINTENANCE,
            req.user.id,
            `Maintenance started: ${ticket.title}`
          );
        } catch (e) {
          logger.warn(`Could not set machine to maintenance: ${e.message}`);
        }
      }
    }

    emitMaintenanceSocket(ticket.societyId, 'maintenance:updated', {
      ticketId: ticket._id,
      machineId: ticket.machineId,
      status: ticket.status,
    });

    res.json(successResponse(ticket, 'Maintenance ticket updated'));
  } catch (error) {
    next(error);
  }
}

module.exports = { listMaintenance, createMaintenance, getMaintenance, updateMaintenance };
