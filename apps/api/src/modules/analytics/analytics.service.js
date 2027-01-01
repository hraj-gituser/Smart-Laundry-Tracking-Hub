/**
 * @file Analytics Service
 * @description MongoDB aggregation pipelines for analytics
 */

const mongoose = require('mongoose');
const Booking = require('../bookings/booking.model');
const Machine = require('../machines/machine.model');
const Maintenance = require('../maintenance/maintenance.model');
const User = require('../users/user.model');
const config = require('../../config');
const { BOOKING_STATUS, MACHINE_STATUS } = require('@smart-laundry/shared');

function toObjectId(id) {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  return new mongoose.Types.ObjectId(id);
}

async function getOverview(societyId) {
  const machineFilter = societyId ? { societyId } : {};
  const bookingFilter = societyId ? { societyId } : {};
  const maintenanceFilter = societyId ? { societyId } : {};

  const [
    totalMachines,
    availableMachines,
    inUseMachines,
    maintenanceOnlyMachines,
    outOfServiceMachines,
    activeMaintenanceTickets,
    activeBookings,
    completedBookings,
    cancelledBookings,
    totalUsers,
  ] = await Promise.all([
    Machine.countDocuments(machineFilter),
    Machine.countDocuments({ ...machineFilter, status: MACHINE_STATUS.AVAILABLE }),
    Machine.countDocuments({ ...machineFilter, status: MACHINE_STATUS.IN_USE }),
    Machine.countDocuments({ ...machineFilter, status: MACHINE_STATUS.MAINTENANCE }),
    Machine.countDocuments({ ...machineFilter, status: MACHINE_STATUS.OUT_OF_SERVICE }),
    Maintenance.countDocuments({ ...maintenanceFilter, status: { $in: ['SCHEDULED', 'IN_PROGRESS'] } }),
    Booking.countDocuments({ ...bookingFilter, status: { $in: [BOOKING_STATUS.HOLD, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] } }),
    Booking.countDocuments({ ...bookingFilter, status: BOOKING_STATUS.COMPLETED }),
    Booking.countDocuments({ ...bookingFilter, status: BOOKING_STATUS.CANCELLED }),
    User.countDocuments(societyId ? { societyId } : {}),
  ]);

  const maintenanceMachines = maintenanceOnlyMachines + outOfServiceMachines;

  return {
    totalMachines,
    availableMachines,
    inUseMachines,
    maintenanceMachines,
    maintenanceOnlyMachines,
    outOfServiceMachines,
    activeMaintenanceTickets,
    activeBookings,
    completedBookings,
    cancelledBookings,
    totalUsers,
  };
}

async function getMachineUsage(societyId, startDate, endDate) {
  const match = {};
  const societyOid = toObjectId(societyId);
  if (societyOid) match.societyId = societyOid;
  if (startDate || endDate) {
    match.slotStart = {};
    if (startDate) match.slotStart.$gte = new Date(startDate);
    if (endDate) match.slotStart.$lte = new Date(endDate);
  }

  const pipeline = [
    { $match: { ...match, status: { $in: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.IN_PROGRESS] } } },
    {
      $group: {
        _id: '$machineId',
        totalBookings: { $sum: 1 },
        totalMinutes: { $sum: 40 },
      },
    },
    {
      $lookup: {
        from: 'machines',
        localField: '_id',
        foreignField: '_id',
        as: 'machine',
      },
    },
    { $unwind: '$machine' },
    {
      $project: {
        machineId: '$machine.machineId',
        machineName: '$machine.machineName',
        facilityName: '$machine.facilityName',
        status: '$machine.status',
        totalBookings: 1,
        totalMinutes: 1,
        utilizationHours: { $divide: ['$totalMinutes', 60] },
      },
    },
    { $sort: { totalBookings: -1 } },
  ];

  return Booking.aggregate(pipeline).option({ allowDiskUse: true });
}

async function getBookingTrends(societyId, startDate, endDate, granularity = 'day') {
  const match = {};
  const societyOid = toObjectId(societyId);
  if (societyOid) match.societyId = societyOid;

  const now = new Date();
  const start = startDate ? new Date(startDate) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const end = endDate ? new Date(endDate) : now;

  match.createdAt = { $gte: start, $lte: end };

  const tz = config.timezone || 'Asia/Kolkata';
  let dateFormat;
  if (granularity === 'week') {
    dateFormat = { $dateToString: { format: '%Y-W%V', date: '$createdAt', timezone: tz } };
  } else {
    dateFormat = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: tz } };
  }

  const pipeline = [
    { $match: match },
    {
      $group: {
        _id: {
          date: dateFormat,
          status: '$status',
        },
        count: { $sum: 1 },
      },
    },
    {
      $group: {
        _id: '$_id.date',
        statuses: {
          $push: {
            status: '$_id.status',
            count: '$count',
          },
        },
        total: { $sum: '$count' },
      },
    },
    {
      $project: {
        _id: 1,
        date: '$_id',
        statuses: 1,
        total: 1,
      },
    },
    { $sort: { _id: 1 } },
  ];

  return Booking.aggregate(pipeline).option({ allowDiskUse: true });
}

async function getPeakHours(societyId) {
  const match = { status: { $in: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.CONFIRMED] } };
  const societyOid = toObjectId(societyId);
  if (societyOid) match.societyId = societyOid;

  const tz = config.timezone || 'Asia/Kolkata';
  const pipeline = [
    { $match: match },
    {
      $group: {
        _id: { $hour: { date: '$slotStart', timezone: tz } },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        hour: '$_id',
        count: 1,
        _id: 0,
      },
    },
  ];

  return Booking.aggregate(pipeline).option({ allowDiskUse: true });
}

/**
 * Identify faulty machines scheduled for maintenance more than `minCount - 1`
 * times (> 2 times by default -> threshold = 3) within the trailing `days` window.
 * Strict aggregation pipeline using indexed $match first, $group, threshold $match,
 * $lookup + $unwind joins, and explicit ObjectId casting.
 */
async function getFaultyMachines(societyId = null, days = 7, threshold = 3) {
  const windowDays = Math.max(1, Number(days) || 7);
  const minCount = Math.max(1, Number(threshold) || 3);
  const windowStart = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  const initialMatch = {
    status: { $ne: 'CANCELLED' },
    createdAt: { $gte: windowStart },
  };
  const societyOid = toObjectId(societyId);
  if (societyOid) {
    initialMatch.societyId = societyOid;
  }

  const pipeline = [
    { $match: initialMatch },
    {
      $group: {
        _id: '$machineId',
        maintenanceCount: { $sum: 1 },
        lastMaintenanceAt: { $max: '$createdAt' },
        firstMaintenanceAt: { $min: '$createdAt' },
        titles: { $push: '$title' },
      },
    },
    { $match: { maintenanceCount: { $gte: minCount } } },
    {
      $lookup: {
        from: 'machines',
        localField: '_id',
        foreignField: '_id',
        as: 'machine',
      },
    },
    { $unwind: '$machine' },
    {
      $lookup: {
        from: 'societies',
        localField: 'machine.societyId',
        foreignField: '_id',
        as: 'society',
      },
    },
    {
      $unwind: {
        path: '$society',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 0,
        machineId: '$_id',
        machineCode: '$machine.machineId',
        machineName: '$machine.machineName',
        facilityName: '$machine.facilityName',
        currentStatus: '$machine.status',
        societyId: '$machine.societyId',
        hostelName: { $ifNull: ['$society.name', 'Assigned Hostel'] },
        maintenanceCount: 1,
        lastMaintenanceAt: 1,
        firstMaintenanceAt: 1,
        recentTitles: { $slice: ['$titles', -3] },
        windowDays: { $literal: windowDays },
      },
    },
    { $sort: { maintenanceCount: -1, lastMaintenanceAt: -1 } },
  ];

  return Maintenance.aggregate(pipeline).option({ allowDiskUse: true });
}

module.exports = {
  getOverview,
  getMachineUsage,
  getBookingTrends,
  getPeakHours,
  getFaultyMachines,
};
