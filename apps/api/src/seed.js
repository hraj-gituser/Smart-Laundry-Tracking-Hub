/**
 * @file Database Seed Script
 * @description Creates sample data for development and testing
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('./config/database');
const User = require('./modules/users/user.model');
const Society = require('./modules/societies/society.model');
const Machine = require('./modules/machines/machine.model');
const Booking = require('./modules/bookings/booking.model');
const Maintenance = require('./modules/maintenance/maintenance.model');
const Notification = require('./modules/notifications/notification.model');
const logger = require('./utils/logger');

async function seed() {
  try {
    await connectDB();
    logger.info('Connected to database. Starting seed...');

    // Clear existing data
    await Promise.all([
      User.deleteMany({}),
      Society.deleteMany({}),
      Machine.deleteMany({}),
      Booking.deleteMany({}),
      Maintenance.deleteMany({}),
      Notification.deleteMany({}),
    ]);
    logger.info('Cleared existing data');

    const superAdminPassword = 'SuperAdmin123!';
    const adminPassword = 'AdminPass123!';
    const operatorPassword = 'OperatorPass123!';
    const maintPassword = 'MaintPass123!';
    const residentPassword = 'ResidentPass123!';

    // Create societies
    const [societyA, societyB] = await Society.create([
      {
        name: 'Satish Dhawan Hostel',
        address: 'Hyderabad Gate Street BHU',
        city: 'Varanasi',
        state: 'Uttar Pradesh',
        zipCode: '220022',
        contactEmail: 'admin@satishostel.com',
        contactPhone: '+91-9876543210',
        maxAdvanceBookingDays: 7,
        isActive: true,
        facilities: [
          { name: 'Main Laundry Room', floor: '1st Floor' },
          { name: 'Block B Laundry', floor: 'Ground Floor' },
        ],
      },
      {
        name: 'Ramanjuan Hostel',
        address: 'Hyderabad Gate BHU',
        city: 'Varanasi',
        state: 'Uttar Pradesh',
        zipCode: '411001',
        contactEmail: 'admin@ramanujan.com',
        contactPhone: '+91-9876543211',
        maxAdvanceBookingDays: 7,
        isActive: true,
        facilities: [
          { name: 'Ground Floor Laundry', floor: 'Ground Floor' },
          { name: 'Terrace Laundry', floor: 'Terrace' },
        ],
      },
    ]);
    logger.info('Created societies');

    // Create users
    const superAdmin = await User.create({
      email: 'super@smartlaundry.com',
      password: superAdminPassword,
      firstName: 'Super',
      lastName: 'Admin',
      phone: '+91-9000000001',
      role: 'super_admin',
      isActive: true,
    });

    const adminA = await User.create({
      email: 'admin.a@smartlaundry.com',
      password: adminPassword,
      firstName: 'Rahul',
      lastName: 'Sharma',
      phone: '+91-9000000002',
      role: 'admin',
      societyId: societyA._id,
      unit: 'Office',
      isActive: true,
    });

    const adminB = await User.create({
      email: 'admin.b@smartlaundry.com',
      password: adminPassword,
      firstName: 'Priya',
      lastName: 'Patel',
      phone: '+91-9000000003',
      role: 'admin',
      societyId: societyB._id,
      unit: 'Office',
      isActive: true,
    });

    const [operator1, operator2] = await User.create([
      {
        email: 'operator1@smartlaundry.com',
        password: operatorPassword,
        firstName: 'Amit',
        lastName: 'Kumar',
        phone: '+91-9000000004',
        role: 'operator',
        societyId: societyA._id,
        isActive: true,
      },
      {
        email: 'operator2@smartlaundry.com',
        password: operatorPassword,
        firstName: 'Sonal',
        lastName: 'Desai',
        phone: '+91-9000000005',
        role: 'operator',
        societyId: societyB._id,
        isActive: true,
      },
    ]);

    const [maint1, maint2] = await User.create([
      {
        email: 'maint1@smartlaundry.com',
        password: maintPassword,
        firstName: 'Vijay',
        lastName: 'Singh',
        phone: '+91-9000000006',
        role: 'maintenance',
        societyId: societyA._id,
        isActive: true,
      },
      {
        email: 'maint2@smartlaundry.com',
        password: maintPassword,
        firstName: 'Deepak',
        lastName: 'Raut',
        phone: '+91-9000000007',
        role: 'maintenance',
        societyId: societyB._id,
        isActive: true,
      },
    ]);

    // Create residents
    const residents = [];
    for (let i = 1; i <= 10; i++) {
      const soc = i <= 5 ? societyA : societyB;
      const resident = await User.create({
        email: `resident${i}@smartlaundry.com`,
        password: residentPassword,
        firstName: ['Ananya', 'Rohan', 'Sneha', 'Karthik', 'Divya', 'Arjun', 'Meera', 'Varun', 'Pooja', 'Nikhil'][i - 1],
        lastName: ['Gupta', 'Joshi', 'Nair', 'Reddy', 'Mehta', 'Rao', 'Iyer', 'Chauhan', 'Verma', 'Bhat'][i - 1],
        phone: `+91-90000001${i.toString().padStart(2, '0')}`,
        role: 'resident',
        societyId: soc._id,
        unit: `Room ${100 + i}`,
        isActive: true,
      });
      residents.push(resident);
    }
    logger.info('Created users');

    // Create machines
    const machines = await Machine.create([
      // Society A machines
      { machineId: 'WD-A-001', societyId: societyA._id, facilityName: 'Main Laundry Room', machineName: 'Washer-Dryer 1', machineType: 'washer_dryer', capacity: 7, status: 'AVAILABLE', isAvailable: true, lastStatusUpdate: new Date() },
      { machineId: 'WD-A-002', societyId: societyA._id, facilityName: 'Main Laundry Room', machineName: 'Washer-Dryer 2', machineType: 'washer_dryer', capacity: 8, status: 'AVAILABLE', isAvailable: true, lastStatusUpdate: new Date() },
      { machineId: 'WD-A-003', societyId: societyA._id, facilityName: 'Block B Laundry', machineName: 'Washer-Dryer 3', machineType: 'washer_dryer', capacity: 6, status: 'AVAILABLE', isAvailable: true, lastStatusUpdate: new Date() },
      { machineId: 'WD-A-004', societyId: societyA._id, facilityName: 'Block B Laundry', machineName: 'Washer-Dryer 4', machineType: 'washer_dryer', capacity: 10, status: 'MAINTENANCE', isAvailable: false, lastStatusUpdate: new Date() },
      // Society B machines
      { machineId: 'WD-B-001', societyId: societyB._id, facilityName: 'Ground Floor Laundry', machineName: 'Washer-Dryer 1', machineType: 'washer_dryer', capacity: 7, status: 'AVAILABLE', isAvailable: true, lastStatusUpdate: new Date() },
      { machineId: 'WD-B-002', societyId: societyB._id, facilityName: 'Ground Floor Laundry', machineName: 'Washer-Dryer 2', machineType: 'washer_dryer', capacity: 8, status: 'AVAILABLE', isAvailable: true, lastStatusUpdate: new Date() },
      { machineId: 'WD-B-003', societyId: societyB._id, facilityName: 'Terrace Laundry', machineName: 'Washer-Dryer 3', machineType: 'washer_dryer', capacity: 6, status: 'AVAILABLE', isAvailable: true, lastStatusUpdate: new Date() },
      { machineId: 'WD-B-004', societyId: societyB._id, facilityName: 'Terrace Laundry', machineName: 'Washer-Dryer 4', machineType: 'washer_dryer', capacity: 10, status: 'AVAILABLE', isAvailable: true, lastStatusUpdate: new Date() },
    ]);
    logger.info('Created machines');

    // Create sample maintenance ticket
    await Maintenance.create({
      machineId: machines[3]._id,
      societyId: societyA._id,
      title: 'Drum bearing replacement',
      description: 'Machine WD-A-004 drum bearing is worn out and needs replacement. Scheduled for maintenance.',
      priority: 'high',
      status: 'IN_PROGRESS',
      scheduledStart: new Date(),
      scheduledEnd: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      assignedTo: maint1._id,
      reportedBy: operator1._id,
    });
    logger.info('Created maintenance tickets');

    // Create sample bookings
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const slotDate = new Date(Date.UTC(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate()));

    await Booking.create([
      {
        userId: residents[0]._id,
        machineId: machines[0]._id,
        societyId: societyA._id,
        slotDate,
        slotIndex: 2,
        slotStart: new Date(tomorrow.getTime() + 7 * 60 * 60 * 1000 + 20 * 60 * 1000),
        slotEnd: new Date(tomorrow.getTime() + 8 * 60 * 60 * 1000),
        status: 'CONFIRMED',
        confirmedAt: new Date(),
      },
      {
        userId: residents[1]._id,
        machineId: machines[1]._id,
        societyId: societyA._id,
        slotDate,
        slotIndex: 3,
        slotStart: new Date(tomorrow.getTime() + 8 * 60 * 60 * 1000),
        slotEnd: new Date(tomorrow.getTime() + 8 * 60 * 60 * 1000 + 40 * 60 * 1000),
        status: 'CONFIRMED',
        confirmedAt: new Date(),
      },
      {
        userId: residents[5]._id,
        machineId: machines[4]._id,
        societyId: societyB._id,
        slotDate,
        slotIndex: 1,
        slotStart: new Date(tomorrow.getTime() + 7 * 60 * 60 * 1000 + 40 * 60 * 1000),
        slotEnd: new Date(tomorrow.getTime() + 8 * 60 * 60 * 1000 + 20 * 60 * 1000),
        status: 'CONFIRMED',
        confirmedAt: new Date(),
      },
    ]);
    logger.info('Created sample bookings');

    // Create sample notifications
    await Notification.create([
      {
        userId: residents[0]._id,
        societyId: societyA._id,
        type: 'booking_confirmed',
        title: 'Booking Confirmed',
        message: 'Your laundry booking for tomorrow has been confirmed.',
        data: {},
      },
      {
        userId: adminA._id,
        societyId: societyA._id,
        type: 'maintenance_scheduled',
        title: 'Maintenance Scheduled',
        message: 'Machine WD-A-004 has been scheduled for maintenance.',
        data: {},
      },
    ]);
    logger.info('Created notifications');

    logger.info('═══════════════════════════════════════════════');
    logger.info('  DATABASE SEEDED SUCCESSFULLY');
    logger.info('═══════════════════════════════════════════════');
    logger.info('');
    logger.info('  Default Accounts:');
    logger.info('  ─────────────────────────────────────────────');
    logger.info('  Super Admin:  super@smartlaundry.com / SuperAdmin123!');
    logger.info('  Admin A:      admin.a@smartlaundry.com / AdminPass123!');
    logger.info('  Admin B:      admin.b@smartlaundry.com / AdminPass123!');
    logger.info('  Operator:     operator1@smartlaundry.com / OperatorPass123!');
    logger.info('  Maintenance:  maint1@smartlaundry.com / MaintPass123!');
    logger.info('  Resident:     resident1@smartlaundry.com / ResidentPass123!');
    logger.info('  (residents 1-10 available)');
    logger.info('');

    await disconnectDB();
    process.exit(0);
  } catch (err) {
    logger.error(`Seed failed: ${err.message}`);
    console.error(err);
    process.exit(1);
  }
}

seed();
