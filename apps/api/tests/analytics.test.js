/**
 * @file Analytics Aggregation Pipelines & Strict RBAC Tests
 */

const request = require('supertest');
const app = require('../src/app');
const { setupTestDB, clearTestDB, teardownTestDB } = require('./setup');
const User = require('../src/modules/users/user.model');
const Society = require('../src/modules/societies/society.model');
const Machine = require('../src/modules/machines/machine.model');
const Maintenance = require('../src/modules/maintenance/maintenance.model');
const Booking = require('../src/modules/bookings/booking.model');
const { BOOKING_STATUS } = require('@smart-laundry/shared');

describe('Analytics Pipelines & RBAC API', () => {
  let societyA, societyB;
  let machineA1, machineA2, machineB1;
  let tokens = {};

  beforeAll(async () => {
    await setupTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();

    societyA = await Society.create({
      name: 'Hostel Alpha',
      address: '1 Alpha Way',
      city: 'Varanasi',
      isActive: true,
    });
    societyB = await Society.create({
      name: 'Hostel Beta',
      address: '2 Beta Way',
      city: 'Varanasi',
      isActive: true,
    });

    machineA1 = await Machine.create({
      machineId: 'WD-A1',
      societyId: societyA._id,
      facilityName: 'Main Laundry',
      machineName: 'Washer A1',
      machineType: 'washer_dryer',
      capacity: 8,
      status: 'AVAILABLE',
    });
    machineA2 = await Machine.create({
      machineId: 'WD-A2',
      societyId: societyA._id,
      facilityName: 'Main Laundry',
      machineName: 'Washer A2',
      machineType: 'washer_dryer',
      capacity: 8,
      status: 'AVAILABLE',
    });
    machineB1 = await Machine.create({
      machineId: 'WD-B1',
      societyId: societyB._id,
      facilityName: 'Beta Laundry',
      machineName: 'Washer B1',
      machineType: 'washer_dryer',
      capacity: 8,
      status: 'AVAILABLE',
    });

    const accounts = [
      { key: 'super_admin', email: 'super@test.com', role: 'super_admin', societyId: societyA._id },
      { key: 'adminA', email: 'adminA@test.com', role: 'admin', societyId: societyA._id },
      { key: 'operatorA', email: 'opA@test.com', role: 'operator', societyId: societyA._id },
      { key: 'maintenanceA', email: 'maintA@test.com', role: 'maintenance', societyId: societyA._id },
      { key: 'residentA', email: 'resA@test.com', role: 'resident', societyId: societyA._id },
    ];

    const createdUsers = {};
    for (const acc of accounts) {
      createdUsers[acc.key] = await User.create({
        email: acc.email,
        password: 'Password123!',
        firstName: acc.key,
        lastName: 'User',
        role: acc.role,
        societyId: acc.societyId,
        isActive: true,
      });
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: acc.email, password: 'Password123!' });
      tokens[acc.key] = res.body.data.accessToken;
    }

    const now = Date.now();
    // Machine A1: 3 non-cancelled maintenances within 7 days -> FLAGGED faulty (> 2 times)
    await Maintenance.create([
      {
        machineId: machineA1._id,
        societyId: societyA._id,
        title: 'Motor check 1',
        status: 'COMPLETED',
        createdAt: new Date(now - 5 * 24 * 60 * 60 * 1000),
      },
      {
        machineId: machineA1._id,
        societyId: societyA._id,
        title: 'Drain valve 2',
        status: 'COMPLETED',
        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
      {
        machineId: machineA1._id,
        societyId: societyA._id,
        title: 'Belt replacement 3',
        status: 'SCHEDULED',
        createdAt: new Date(now - 1 * 24 * 60 * 60 * 1000),
      },
    ]);

    // Machine A2: only 2 active/completed + 1 CANCELLED -> NOT flagged
    await Maintenance.create([
      {
        machineId: machineA2._id,
        societyId: societyA._id,
        title: 'Check 1',
        status: 'COMPLETED',
        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
      {
        machineId: machineA2._id,
        societyId: societyA._id,
        title: 'Check 2',
        status: 'SCHEDULED',
        createdAt: new Date(now - 1 * 24 * 60 * 60 * 1000),
      },
      {
        machineId: machineA2._id,
        societyId: societyA._id,
        title: 'Cancelled false alarm',
        status: 'CANCELLED',
        createdAt: new Date(now - 1 * 24 * 60 * 60 * 1000),
      },
    ]);

    // Machine B1: 3 maintenances older than 7 days -> NOT flagged
    await Maintenance.collection.insertMany([
      {
        machineId: machineB1._id,
        societyId: societyB._id,
        title: 'Old check 1',
        status: 'COMPLETED',
        createdAt: new Date(now - 12 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(now - 12 * 24 * 60 * 60 * 1000),
      },
      {
        machineId: machineB1._id,
        societyId: societyB._id,
        title: 'Old check 2',
        status: 'COMPLETED',
        createdAt: new Date(now - 11 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(now - 11 * 24 * 60 * 60 * 1000),
      },
      {
        machineId: machineB1._id,
        societyId: societyB._id,
        title: 'Old check 3',
        status: 'COMPLETED',
        createdAt: new Date(now - 10 * 24 * 60 * 60 * 1000),
        updatedAt: new Date(now - 10 * 24 * 60 * 60 * 1000),
      },
    ]);

    // Seed bookings in Society A & Society B for trends & peak hours isolation tests
    const slotDate = new Date('2027-01-05T00:00:00.000Z');
    await Booking.create([
      {
        userId: createdUsers.residentA._id,
        machineId: machineA1._id,
        societyId: societyA._id,
        slotDate,
        slotIndex: 10,
        slotStart: new Date('2027-01-05T09:00:00+05:30'),
        slotEnd: new Date('2027-01-05T09:40:00+05:30'),
        status: BOOKING_STATUS.CONFIRMED,
      },
      {
        userId: createdUsers.adminA._id,
        machineId: machineB1._id,
        societyId: societyB._id,
        slotDate,
        slotIndex: 11,
        slotStart: new Date('2027-01-05T14:00:00+05:30'),
        slotEnd: new Date('2027-01-05T14:40:00+05:30'),
        status: BOOKING_STATUS.COMPLETED,
      },
    ]);
  });

  describe('GET /api/v1/analytics/faulty-machines (Super Admin ONLY)', () => {
    it('flags machines with >2 maintenances in 7 days for super_admin only', async () => {
      const res = await request(app)
        .get('/api/v1/analytics/faulty-machines')
        .set('Authorization', `Bearer ${tokens.super_admin}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].machineCode).toBe('WD-A1');
      expect(res.body.data[0].maintenanceCount).toBe(3);
      expect(res.body.data[0].hostelName).toBe('Hostel Alpha');
    });

    it('forbids admin, operator, maintenance, and resident from viewing faulty machines', async () => {
      for (const roleKey of ['adminA', 'operatorA', 'maintenanceA', 'residentA']) {
        const res = await request(app)
          .get('/api/v1/analytics/faulty-machines')
          .set('Authorization', `Bearer ${tokens[roleKey]}`);
        expect(res.status).toBe(403);
      }
    });
  });

  describe('GET /api/v1/analytics/peak-hours & booking-trends (All Roles + Tenant Isolation)', () => {
    it('allows all roles to view peak hours and daily booking trends scoped to their hostel', async () => {
      for (const roleKey of ['super_admin', 'adminA', 'operatorA', 'maintenanceA', 'residentA']) {
        const [peakRes, trendRes] = await Promise.all([
          request(app)
            .get('/api/v1/analytics/peak-hours')
            .set('Authorization', `Bearer ${tokens[roleKey]}`),
          request(app)
            .get('/api/v1/analytics/booking-trends')
            .set('Authorization', `Bearer ${tokens[roleKey]}`),
        ]);

        expect(peakRes.status).toBe(200);
        expect(trendRes.status).toBe(200);

        if (roleKey === 'super_admin') {
          // Super admin sees both Society A (hour 9) & Society B (hour 14)
          expect(peakRes.body.data.length).toBe(2);
        } else {
          // All hostel roles strictly see only Society A (hour 9, 1 booking)
          expect(peakRes.body.data.length).toBe(1);
          expect(peakRes.body.data[0].hour).toBe(9);
          expect(peakRes.body.data[0].count).toBe(1);
        }
      }
    });

    it('blocks non-super_admin roles from querying another hostel via ?societyId', async () => {
      const res = await request(app)
        .get(`/api/v1/analytics/peak-hours?societyId=${societyB._id}`)
        .set('Authorization', `Bearer ${tokens.residentA}`);
      expect(res.status).toBe(403);

      const adminOtherRes = await request(app)
        .get(`/api/v1/analytics/booking-trends?societyId=${societyB._id}`)
        .set('Authorization', `Bearer ${tokens.adminA}`);
      expect(adminOtherRes.status).toBe(403);
    });
  });
});
