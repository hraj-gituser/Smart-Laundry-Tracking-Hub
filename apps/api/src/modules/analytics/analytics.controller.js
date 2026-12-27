const analyticsService = require('./analytics.service');
const bookingService = require('../bookings/booking.service');
const { successResponse } = require('@smart-laundry/shared');
const mongoose = require('mongoose');

async function overview(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses({ force: true });
    const societyId = req.user.role === 'super_admin' ? req.query.societyId : req.user.societyId;
    const data = await analyticsService.getOverview(societyId ? new mongoose.Types.ObjectId(societyId) : null);
    res.json(successResponse(data, 'Analytics overview'));
  } catch (error) {
    next(error);
  }
}

async function machineUsage(req, res, next) {
  try {
    const societyId = req.user.role === 'super_admin' ? req.query.societyId : req.user.societyId;
    const data = await analyticsService.getMachineUsage(
      societyId ? new mongoose.Types.ObjectId(societyId) : null,
      req.query.startDate,
      req.query.endDate
    );
    res.json(successResponse(data, 'Machine usage analytics'));
  } catch (error) {
    next(error);
  }
}

async function bookingTrends(req, res, next) {
  try {
    const societyId = req.user.role === 'super_admin' ? req.query.societyId : req.user.societyId;
    const data = await analyticsService.getBookingTrends(
      societyId ? new mongoose.Types.ObjectId(societyId) : null,
      req.query.startDate,
      req.query.endDate,
      req.query.granularity
    );
    res.json(successResponse(data, 'Booking trends'));
  } catch (error) {
    next(error);
  }
}

async function peakHours(req, res, next) {
  try {
    const societyId = req.user.role === 'super_admin' ? req.query.societyId : req.user.societyId;
    const data = await analyticsService.getPeakHours(
      societyId ? new mongoose.Types.ObjectId(societyId) : null
    );
    res.json(successResponse(data, 'Peak usage hours'));
  } catch (error) {
    next(error);
  }
}

module.exports = { overview, machineUsage, bookingTrends, peakHours };
