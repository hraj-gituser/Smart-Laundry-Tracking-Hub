/**
 * @file Maintenance Controller
 */

const Maintenance = require('./maintenance.model');
const Machine = require('../machines/machine.model');
const Booking = require('../bookings/booking.model');
const machineService = require('../machines/machine.service');
const bookingService = require('../bookings/booking.service');
const { successResponse, MACHINE_STATUS, BOOKING_STATUS } = require('@smart-laundry/shared');
const { parsePagination, paginationMeta, timeRangesOverlap } = require('../../utils/helpers');
const logger = require('../../utils/logger');

async function listMaintenance(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
 
    if (req.user.role === 'admin') filter.societyId = req.user.societyId;
    if (req.user.role === 'maintenance') filter.assignedTo = req.user.id;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.machineId) filter.machineId = req.query.machineId;
    if (req.query.priority) filter.priority = req.query.priority;

    const [tickets, total] = await Promise.all([
      Maintenance.find(filter)
        .populate('machineId', 'machineName machineId')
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
    const data = {
      ...req.body,
      reportedBy: req.user.id,
    };

    const machine = await Machine.findById(data.machineId);
    if (!machine) {
      return res.status(404).json({ success: false, message: 'Target machine not found' });
    }

    if (req.user.role === 'admin') {
      data.societyId = req.user.societyId;
    } else if (!data.societyId) {
      data.societyId = machine.societyId;
    }

    // Check for booking conflicts
    if (data.scheduledStart && data.scheduledEnd) {
      const conflictingBookings = await Booking.find({
        machineId: data.machineId,
        status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
        slotStart: { $lt: new Date(data.scheduledEnd) },
        slotEnd: { $gt: new Date(data.scheduledStart) },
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
    }

    const ticket = await Maintenance.create(data);

    // Update machine status if maintenance starts now
    if (new Date(data.scheduledStart) <= new Date()) {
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
    await bookingService.syncTimeBasedStatuses();
    const ticket = await Maintenance.findById(req.params.id)
      .populate('machineId', 'machineName machineId')
      .populate('assignedTo', 'firstName lastName')
      .populate('reportedBy', 'firstName lastName');

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Maintenance ticket not found' });
    }

    res.json(successResponse(ticket));
  } catch (error) {
    next(error);
  }
}

async function updateMaintenance(req, res, next) {
  try {
    const ticket = await Maintenance.findByIdAndUpdate(
      req.params.id,
      { ...req.body },
      { new: true, runValidators: true }
    );

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Maintenance ticket not found' });
    }

    // If completed, restore machine status
    if (req.body.status === 'COMPLETED') {
      ticket.completedAt = new Date();
      await ticket.save();

      try {
        await machineService.updateMachineStatus(
          ticket.machineId,
          MACHINE_STATUS.AVAILABLE,
          req.user.id,
          'Maintenance completed'
        );
      } catch (e) {
        logger.warn(`Could not restore machine status: ${e.message}`);
      }
    }

    res.json(successResponse(ticket, 'Maintenance ticket updated'));
  } catch (error) {
    next(error);
  }
}

module.exports = { listMaintenance, createMaintenance, getMaintenance, updateMaintenance };
