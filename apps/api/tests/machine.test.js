/**
 * @file Machine API Tests
 */


const request = require('supertest');
const app = require('../src/app');
const { setupTestDB, clearTestDB, teardownTestDB } = require('./setup');
const User = require('../src/modules/users/user.model');
const Society = require('../src/modules/societies/society.model');
const Machine = require('../src/modules/machines/machine.model');
const Maintenance = require('../src/modules/maintenance/maintenance.model');
const Notification = require('../src/modules/notifications/notification.model');
const bcrypt = require('bcryptjs');

describe('Machine API', () => {
  let adminToken, residentToken, societyId, machineId;

  beforeAll(async () => {
    await setupTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();

    const society = await Society.create({
      name: 'Sunrise Hostel',
      address: '123 Campus Rd',
      city: 'Mumbai',
      state: 'MH',
      zipCode: '400001',
      maxAdvanceBookingDays: 7,
      isActive: true,
    });
    societyId = society._id;

    // Admin user (User pre-save hook hashes plaintext password)
    await User.create({
      email: 'admin@test.com',
      password: 'TestPass123!',
      firstName: 'Admin',
      lastName: 'User',
      role: 'admin',
      societyId,
      isActive: true,
    });

    // Resident user
    await User.create({
      email: 'resident@test.com',
      password: 'TestPass123!',
      firstName: 'Resident',
      lastName: 'User',
      role: 'resident',
      societyId,
      isActive: true,
    });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.com', password: 'TestPass123!' });
    adminToken = adminLogin.body.data.accessToken;

    const resLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'resident@test.com', password: 'TestPass123!' });
    residentToken = resLogin.body.data.accessToken;

    const machine = await Machine.create({
      machineId: 'WD-01',
      societyId,
      facilityName: 'Main Laundry',
      machineName: 'Front Load Washer 1',
      machineType: 'washer_dryer',
      capacity: 8,
      status: 'AVAILABLE',
      isAvailable: true,
      lastStatusUpdate: new Date(),
    });
    machineId = machine._id;
  });

  describe('GET /api/v1/machines', () => {
    it('should list machines in the society', async () => {
      const res = await request(app)
        .get('/api/v1/machines')
        .set('Authorization', `Bearer ${residentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBe(1);
    });
  });

  describe('POST /api/v1/machines', () => {
    it('should allow admin to create a new machine', async () => {
      const res = await request(app)
        .post('/api/v1/machines')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          machineId: 'WD-02',
          facilityName: 'Main Laundry',
          machineName: 'Front Load Washer 2',
          machineType: 'washer_dryer',
          capacity: 10,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.machineId).toBe('WD-02');
    });

    it('should forbid resident from creating a machine', async () => {
      const res = await request(app)
        .post('/api/v1/machines')
        .set('Authorization', `Bearer ${residentToken}`)
        .send({
          machineId: 'WD-03',
          facilityName: 'Main Laundry',
          machineName: 'Front Load Washer 3',
          machineType: 'washer_dryer',
          capacity: 8,
        });

      expect(res.status).toBe(403);
    });
  });

  describe('PATCH /api/v1/machines/:id/status', () => {
    it('should transition machine status properly', async () => {
      const res = await request(app)
        .patch(`/api/v1/machines/${machineId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'MAINTENANCE',
          reason: 'Routine inspection',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('MAINTENANCE');
    });
  });

  describe('Hostels RBAC & Fault Report Notifications', () => {
    it('should list public hostels without authentication and allow only super_admin to create hostels', async () => {
      await User.create({
        email: 'super@test.com',
        password: 'TestPass123!',
        firstName: 'Super',
        lastName: 'Admin',
        role: 'super_admin',
        isActive: true,
      });

      const superLogin = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'super@test.com', password: 'TestPass123!' });
      const superToken = superLogin.body.data.accessToken;

      const adminCreate = await request(app)
        .post('/api/v1/societies')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Blocked Hostel', address: '123 Road' });
      expect(adminCreate.status).toBe(403);

      const superCreate = await request(app)
        .post('/api/v1/societies')
        .set('Authorization', `Bearer ${superToken}`)
        .send({ name: 'Aryabhatta Hostel', address: '456 Campus Ave', city: 'Varanasi', state: 'UP' });
      expect(superCreate.status).toBe(201);

      const publicRes = await request(app).get('/api/v1/societies/public');
      expect(publicRes.status).toBe(200);
      const names = publicRes.body.data.map((s) => s.name);
      expect(names).toContain('Sunrise Hostel');
      expect(names).toContain('Aryabhatta Hostel');
    });

    it('should route fault complaints to notifications for super_admin + hostel admin (not Maintenance Hub) and resolve across both', async () => {
      const otherSociety = await Society.create({
        name: 'Other Hostel',
        address: '999 Side Rd',
        isActive: true,
      });

      const superUser = await User.create({
        email: 'super2@test.com',
        password: 'TestPass123!',
        firstName: 'Super',
        lastName: 'Admin',
        role: 'super_admin',
        isActive: true,
      });

      const otherAdmin = await User.create({
        email: 'otheradmin@test.com',
        password: 'TestPass123!',
        firstName: 'Other',
        lastName: 'Admin',
        role: 'admin',
        societyId: otherSociety._id,
        isActive: true,
      });

      const [superLogin, otherLogin] = await Promise.all([
        request(app).post('/api/v1/auth/login').send({ email: 'super2@test.com', password: 'TestPass123!' }),
        request(app).post('/api/v1/auth/login').send({ email: 'otheradmin@test.com', password: 'TestPass123!' }),
      ]);
      const superToken = superLogin.body.data.accessToken;
      const otherAdminToken = otherLogin.body.data.accessToken;

      const reportRes = await request(app)
        .post(`/api/v1/machines/${machineId}/fault-reports`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({
          title: 'Door latch jammed',
          description: 'Washer door is stuck after spin cycle',
          priority: 'high',
        });

      expect(reportRes.status).toBe(201);
      expect(reportRes.body.data.status).toBe('OPEN');

      // Ensure no Maintenance Hub ticket was created
      const maintCount = await Maintenance.countDocuments({ machineId });
      expect(maintCount).toBe(0);

      // Matching hostel admin and super_admin receive unread notification; other hostel admin does not
      const [adminNotifs, superNotifs, otherNotifs] = await Promise.all([
        request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${adminToken}`),
        request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${superToken}`),
        request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${otherAdminToken}`),
      ]);

      expect(adminNotifs.body.meta.unreadCount).toBe(1);
      expect(superNotifs.body.meta.unreadCount).toBe(1);
      expect(otherNotifs.body.meta.unreadCount).toBe(0);
      expect(otherAdmin._id).toBeTruthy();

      const adminNotifId = adminNotifs.body.data[0]._id;

      // Other hostel admin cannot resolve Sunrise Hostel's complaint
      const forbiddenResolve = await request(app)
        .patch(`/api/v1/notifications/${adminNotifId}/resolve`)
        .set('Authorization', `Bearer ${otherAdminToken}`);
      expect(forbiddenResolve.status).toBe(403);

      // Hostel admin resolves complaint -> clears unread & marks SOLVED for both hostel admin and super_admin
      const resolveRes = await request(app)
        .patch(`/api/v1/notifications/${adminNotifId}/resolve`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.data.data.status).toBe('SOLVED');

      const superAfter = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${superToken}`);
      expect(superAfter.body.meta.unreadCount).toBe(0);
      expect(superAfter.body.data[0].data.status).toBe('SOLVED');
      expect(superUser._id).toBeTruthy();
    });
  });
});
