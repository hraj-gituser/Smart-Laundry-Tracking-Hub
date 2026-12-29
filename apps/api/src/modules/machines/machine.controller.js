/**
 * @file Machine Controller
 * @description HTTP handlers for machine operations
 */

const mongoose = require('mongoose');
const Machine = require('./machine.model');
const MachineHistory = require('./machineHistory.model');
const Maintenance = require('../maintenance/maintenance.model');
const Booking = require('../bookings/booking.model');
const Society = require('../societies/society.model');
const User = require('../users/user.model');
const machineService = require('./machine.service');
const bookingService = require('../bookings/booking.service');
const notificationService = require('../notifications/notification.service');
const { getIO } = require('../../sockets');
const { successResponse, MACHINE_STATUS, BOOKING_STATUS, SOCKET_EVENTS, NOTIFICATION_TYPE } = require('@smart-laundry/shared');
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
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Machine not found' });
    }
    const machine = await Machine.findById(req.params.id);
    if (!machine) {
      return res.status(404).json({ success: false, message: 'Machine not found' });
    }
    if (
      req.user.role !== 'super_admin' &&
      req.user.societyId &&
      machine.societyId.toString() !== req.user.societyId.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Access denied for this machine' });
    }
    res.json(successResponse(machine));
  } catch (error) {
    next(error);
  }
}

async function getMachineDetails(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses({ force: true });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Machine not found' });
    }

    const machine = await Machine.findById(req.params.id).populate('societyId', 'name city state');
    if (!machine) {
      return res.status(404).json({ success: false, message: 'Machine not found' });
    }

    const machineSocietyId = machine.societyId?._id || machine.societyId;
    if (
      req.user.role !== 'super_admin' &&
      req.user.societyId &&
      machineSocietyId.toString() !== req.user.societyId.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Access denied for this machine' });
    }

    const now = new Date();
    const [activeMaintenance, upcomingMaintenance, recentHistory, activeBooking, alternativeMachines] =
      await Promise.all([
        Maintenance.findOne({
          machineId: machine._id,
          status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
          scheduledStart: { $lte: now },
          scheduledEnd: { $gt: now },
        })
          .sort({ scheduledStart: -1 })
          .populate('assignedTo', 'firstName lastName')
          .populate('reportedBy', 'firstName lastName'),
        Maintenance.find({
          machineId: machine._id,
          status: 'SCHEDULED',
          scheduledStart: { $gt: now },
        })
          .sort({ scheduledStart: 1 })
          .limit(5),
        MachineHistory.find({ machineId: machine._id })
          .populate('changedBy', 'firstName lastName role')
          .sort({ timestamp: -1 })
          .limit(10),
        Booking.findOne({
          machineId: machine._id,
          status: BOOKING_STATUS.IN_PROGRESS,
        }).select('slotStart slotEnd status startedAt'),
        Machine.find({
          societyId: machineSocietyId,
          _id: { $ne: machine._id },
          status: MACHINE_STATUS.AVAILABLE,
        })
          .select('machineId machineName facilityName capacity status')
          .sort({ machineName: 1 })
          .limit(6),
      ]);

    const isUnderMaintenance =
      machine.status === MACHINE_STATUS.MAINTENANCE ||
      machine.status === MACHINE_STATUS.OUT_OF_SERVICE ||
      Boolean(activeMaintenance);

    const accessible = !isUnderMaintenance;
    const maintenanceMessage = isUnderMaintenance
      ? "Sorry!! This machine is under maintenance and you can't access it right now. Please use the other machines for now if available. Sorry for the inconvenience caused."
      : null;

    res.json(
      successResponse(
        {
          machine,
          accessible,
          isUnderMaintenance,
          maintenanceMessage,
          activeMaintenance,
          upcomingMaintenance,
          recentHistory,
          activeBooking,
          alternativeMachines,
        },
        isUnderMaintenance ? 'Machine is currently under maintenance' : 'Machine details retrieved'
      )
    );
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

    if (
      req.user.role !== 'super_admin' &&
      req.user.societyId &&
      machine.societyId.toString() !== req.user.societyId.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Access denied for this machine' });
    }

    const [society, reporter, superAdmins, hostelAdmins] = await Promise.all([
      Society.findById(machine.societyId).select('name'),
      User.findById(req.user.id).select('firstName lastName email'),
      User.find({ role: 'super_admin', isActive: true }).select('_id'),
      User.find({ role: 'admin', societyId: machine.societyId, isActive: true }).select('_id'),
    ]);

    const recipientMap = new Map();
    [...superAdmins, ...hostelAdmins].forEach((u) => {
      recipientMap.set(u._id.toString(), u._id);
    });

    const complaintId = new mongoose.Types.ObjectId().toString();
    const title = req.body.title || 'Fault Report';
    const description = req.body.description;
    const priority = req.body.priority || 'medium';
    const societyName = society?.name || 'Hostel';
    const reporterName = reporter
      ? `${reporter.firstName} ${reporter.lastName}`.trim()
      : 'Resident';

    const notificationData = {
      complaintId,
      machineId: machine._id,
      machineIdentifier: machine.machineId,
      machineName: machine.name,
      facilityName: machine.facilityName,
      societyId: machine.societyId,
      societyName,
      title,
      description,
      priority,
      reportedBy: req.user.id,
      reporterName,
      reporterEmail: reporter?.email || req.user.email,
      status: 'OPEN',
    };

    const recipientIds = Array.from(recipientMap.values());
    await Promise.all(
      recipientIds.map((recipientId) =>
        notificationService.createNotification(
          recipientId,
          machine.societyId,
          NOTIFICATION_TYPE.FAULT_REPORTED,
          `Fault Reported: ${machine.name} (${machine.machineId})`,
          `${title} — ${description}`,
          notificationData
        )
      )
    );

    res.status(201).json(
      successResponse(
        {
          complaintId,
          machineId: machine._id,
          societyId: machine.societyId,
          title,
          description,
          priority,
          status: 'OPEN',
          notifiedCount: recipientIds.length,
        },
        'Fault reported to hostel admin and super admin'
      )
    );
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
  getMachineDetails,
  createMachine,
  updateMachine,
  getMachineHistory,
  getMachineAvailability,
  reportFault,
  updateMachineStatus,
};
