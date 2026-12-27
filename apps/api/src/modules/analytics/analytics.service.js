/**
 * @file Analytics Service
 * @description MongoDB aggregation pipelines for analytics
 */

const Booking = require('../bookings/booking.model');
const Machine = require('../machines/machine.model');
const Maintenance = require('../maintenance/maintenance.model');
const User = require('../users/user.model');
const config = require('../../config');
const { BOOKING_STATUS, MACHINE_STATUS } = require('@smart-laundry/shared');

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
  if (societyId) match.societyId = societyId;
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

  return Booking.aggregate(pipeline);
}

async function getBookingTrends(societyId, startDate, endDate, granularity = 'day') {
  const match = {};
  if (societyId) match.societyId = societyId;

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
    { $sort: { _id: 1 } },
  ];

  return Booking.aggregate(pipeline);
}

async function getPeakHours(societyId) {
  const match = { status: { $in: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.CONFIRMED] } };
  if (societyId) match.societyId = societyId;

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

  return Booking.aggregate(pipeline);
}

module.exports = { getOverview, getMachineUsage, getBookingTrends, getPeakHours };
