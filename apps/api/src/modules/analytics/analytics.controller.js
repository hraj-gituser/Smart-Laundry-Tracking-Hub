const analyticsService = require('./analytics.service');
const bookingService = require('../bookings/booking.service');
const { successResponse } = require('@smart-laundry/shared');
const { ForbiddenError, ValidationError } = require('../../utils/errors');
const mongoose = require('mongoose');

function resolveScopedSocietyId(req) {
  if (req.user.role === 'super_admin') {
    if (!req.query.societyId) return null;
    if (!mongoose.Types.ObjectId.isValid(req.query.societyId)) {
      throw new ValidationError('Invalid hostel ID filter');
    }
    return new mongoose.Types.ObjectId(req.query.societyId);
  }

  const userSocietyStr = req.user.societyId ? req.user.societyId.toString() : null;
  if (req.query.societyId && req.query.societyId !== userSocietyStr) {
    throw new ForbiddenError('Access denied for other hostel analytics');
  }
  if (!userSocietyStr) {
    // Non-super-admin without an assigned hostel must never fall back to global cross-tenant data
    return new mongoose.Types.ObjectId('000000000000000000000000');
  }
  return new mongoose.Types.ObjectId(userSocietyStr);
}

async function overview(req, res, next) {
  try {
    await bookingService.syncTimeBasedStatuses({ force: true });
    const societyId = resolveScopedSocietyId(req);
    const data = await analyticsService.getOverview(societyId);
    res.json(successResponse(data, 'Analytics overview'));
  } catch (error) {
    next(error);
  }
}

async function machineUsage(req, res, next) {
  try {
    const societyId = resolveScopedSocietyId(req);
    const data = await analyticsService.getMachineUsage(
      societyId,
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
    const societyId = resolveScopedSocietyId(req);
    const data = await analyticsService.getBookingTrends(
      societyId,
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
    const societyId = resolveScopedSocietyId(req);
    const data = await analyticsService.getPeakHours(societyId);
    res.json(successResponse(data, 'Peak usage hours'));
  } catch (error) {
    next(error);
  }
}

async function faultyMachines(req, res, next) {
  try {
    const societyId = resolveScopedSocietyId(req);
    const days = req.query.days ? parseInt(req.query.days, 10) : 7;
    const data = await analyticsService.getFaultyMachines(societyId, days, 3);
    res.json(successResponse(data, 'Faulty machine report retrieved'));
  } catch (error) {
    next(error);
  }
}

module.exports = { overview, machineUsage, bookingTrends, peakHours, faultyMachines };
