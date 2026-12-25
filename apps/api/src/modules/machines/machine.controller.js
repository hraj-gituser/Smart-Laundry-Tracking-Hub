/**
 * @file Machine Controller
 * @description HTTP handlers for machine operations
 */

const mongoose = require('mongoose');
const Machine = require('./machine.model');
const MachineHistory = require('./machineHistory.model');
const Maintenance = require('../maintenance/maintenance.model');
const Society = require('../societies/society.model');
const machineService = require('./machine.service');
const bookingService = require('../bookings/booking.service');
const { getIO } = require('../../sockets');
const { successResponse, MACHINE_STATUS, SOCKET_EVENTS } = require('@smart-laundry/shared');
const { parsePagination, paginationMeta, parseSort } = require('../../utils/helpers');

async function listMachines(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const { page, limit, skip } = parsePagination(req.query);
    const sort = parseSort(req.query.sort);
    const filter = {};

    // Tenant isolation
    if (['resident', 'admin', 'operator'].includes(req.user.role) && req.user.societyId) {
      filter.societyId = req.user.societyId;
    }
    if (req.query.societyId && ['super_admin'].includes(req.user.role)) {
      filter.societyId = new mongoose.Types.ObjectId(req.query.societyId);
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.facilityName) filter.facilityName = { $regex: req.query.facilityName, $options: 'i' };
    if (req.query.search) {
      filter.$or = [
        { machineName: { $regex: req.query.search, $options: 'i' } },
        { machineId: { $regex: req.query.search, $options: 'i' } },
      ];
    }

    const [machines, total] = await Promise.all([
      Machine.find(filter).sort(sort).skip(skip).limit(limit),
      Machine.countDocuments(filter),
    ]);

    const aggFilter = { ...filter };
    if (aggFilter.societyId && typeof aggFilter.societyId === 'string') {
      aggFilter.societyId = new mongoose.Types.ObjectId(aggFilter.societyId);
    }

    const statusCountsAgg = await Machine.aggregate([
      { $match: aggFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const statusCounts = {};
    for (const row of statusCountsAgg) {
      statusCounts[row._id] = row.count;
    }

    res.json(successResponse(machines, 'Machines retrieved', {
      ...paginationMeta(total, page, limit),
      statusCounts,
    }));
  } catch (error) {
    next(error);
  }
}

async function getMachine(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses();
    const machine = await Machine.findById(req.params.id);
    if (!machine) {
      return res.status(404).json({ success: false, message: 'Machine not found' });
    }
    res.json(successResponse(machine));
  } catch (error) {
    next(error);
  }
}

async function createMachine(req, res, next) {
  try {
    const data = { ...req.body };
    if (req.user.role === 'admin') {
      data.societyId = req.user.societyId;
    } else if (!data.societyId) {
      const defaultSociety = await Society.findOne({ isActive: true }).sort({ createdAt: 1 });
      if (!defaultSociety) {
        return res.status(400).json({ success: false, message: 'No active society found. Please create a society first.' });
      }
      data.societyId = defaultSociety._id;
    }

    if (!data.societyId) {
      return res.status(400).json({ success: false, message: 'Society ID is required to create a machine.' });
    }

    const machine = await Machine.create(data);
    try {
      const io = getIO();
      if (io) {
        io.to(`society:${machine.societyId}`).emit(SOCKET_EVENTS.MACHINE_STATUS_CHANGED, {
          machineId: machine._id,
          machineIdentifier: machine.machineId,
          newStatus: machine.status,
          lastStatusUpdate: machine.lastStatusUpdate,
        });
      }
    } catch (_e) { /* ignore socket emit error */ }
    res.status(201).json(successResponse(machine, 'Machine created'));
  } catch (error) {
    next(error);
  }
}

async function updateMachine(req, res, next) {
  try {
    const { status, ...updateData } = req.body;

    const machine = await Machine.findByIdAndUpdate(
      req.params.id,
      { ...updateData, lastStatusUpdate: new Date() },
      { new: true, runValidators: true }
    );

    if (!machine) {
      return res.status(404).json({ success: false, message: 'Machine not found' });
    }

    // Handle status change separately with validation
    if (status && status !== machine.status) {
      const updated = await machineService.updateMachineStatus(
        req.params.id,
        status,
        req.user.id,
        req.body.statusReason || 'Admin update'
      );
      return res.json(successResponse(updated, 'Machine updated'));
    }

    res.json(successResponse(machine, 'Machine updated'));
  } catch (error) {
    next(error);
  }
}

async function getMachineHistory(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const [history, total] = await Promise.all([
      MachineHistory.find({ machineId: req.params.id })
        .populate('changedBy', 'firstName lastName email')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit),
      MachineHistory.countDocuments({ machineId: req.params.id }),
    ]);

    res.json(successResponse(history, 'Machine history retrieved', paginationMeta(total, page, limit)));
  } catch (error) {
    next(error);
  }
}

async function getMachineAvailability(req, res, next) {
  try {
    const bookingService = require('../bookings/booking.service');
    const { date } = req.query;
    if (!date) {
      return res.status(400).json({ success: false, message: 'Date parameter required' });
    }
    const slots = await bookingService.getAvailability(req.params.id, date);
    res.json(successResponse(slots, 'Availability retrieved'));
  } catch (error) {
    next(error);
  }
}

async function reportFault(req, res, next) {
  try {
    const machine = await Machine.findById(req.params.id);
    if (!machine) {
      return res.status(404).json({ success: false, message: 'Machine not found' });
    }

    const ticket = await Maintenance.create({
      machineId: machine._id,
      societyId: machine.societyId,
      title: req.body.title || 'Fault Report',
      description: req.body.description,
      priority: req.body.priority || 'medium',
      status: 'SCHEDULED',
      reportedBy: req.user.id,
      scheduledStart: new Date(),
      scheduledEnd: new Date(Date.now() + 4 * 60 * 60 * 1000), // Default 4 hours
    });

    res.status(201).json(successResponse(ticket, 'Fault reported'));
  } catch (error) {
    next(error);
  }
}

async function updateMachineStatus(req, res, next) {
  try {
    const { status, reason } = req.body;
    const machine = await machineService.updateMachineStatus(
      req.params.id,
      status,
      req.user.id,
      reason || 'Status update'
    );
    res.json(successResponse(machine, 'Machine status updated'));
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listMachines,
  getMachine,
  createMachine,
  updateMachine,
  getMachineHistory,
  getMachineAvailability,
  reportFault,
  updateMachineStatus,
};
