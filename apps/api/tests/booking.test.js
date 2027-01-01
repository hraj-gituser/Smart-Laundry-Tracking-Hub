/**
 * @file Booking API Tests
 */


const request = require('supertest');
const app = require('../src/app');
const { setupTestDB, clearTestDB, teardownTestDB } = require('./setup');
const User = require('../src/modules/users/user.model');
const Society = require('../src/modules/societies/society.model');
const Machine = require('../src/modules/machines/machine.model');
const Booking = require('../src/modules/bookings/booking.model');
const Maintenance = require('../src/modules/maintenance/maintenance.model');
const bcrypt = require('bcryptjs');

describe('Booking API', () => {
  let token, userId, societyId, machineId, society, machine;

  beforeAll(async () => {
    await setupTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();

    // Create society
    society = await Society.create({
      name: 'Test Hostel',
      address: '123 Test St',
      city: 'Test City',
      state: 'Test State',
      zipCode: '12345',
      maxAdvanceBookingDays: 7,
      isActive: true,
    });
    societyId = society._id;

    // Create machine
    machine = await Machine.create({
      machineId: 'WD-TEST-001',
      societyId,
      facilityName: 'Test Laundry',
      machineName: 'Test Machine 1',
      machineType: 'washer_dryer',
      capacity: 7,
      status: 'AVAILABLE',
      isAvailable: true,
      lastStatusUpdate: new Date(),
    });
    machineId = machine._id;

    // Create and login user (User pre-save hook hashes plaintext password)
    const user = await User.create({
      email: 'booker@example.com',
      password: 'TestPass123!',
      firstName: 'Booker',
      lastName: 'Test',
      role: 'resident',
      societyId,
      isActive: true,
    });
    userId = user._id;

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'booker@example.com', password: 'TestPass123!' });

    token = loginRes.body.data.accessToken;
  });

  describe('POST /api/v1/bookings/holds', () => {
    it('should create a booking hold for a future slot', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 2);
      const slotDate = futureDate.toISOString().split('T')[0];

      const res = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({
          machineId: machineId.toString(),
          slotDate,
          slotIndex: 2,
          idempotencyKey: 'test-key-1',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('HOLD');
    });

    it('should reject double-booking same machine and slot', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 2);
      const slotDate = futureDate.toISOString().split('T')[0];

      // First booking
      await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 2 });

      // Create second user
      await User.create({
        email: 'booker2@example.com', password: 'TestPass123!',
        firstName: 'Booker2', lastName: 'Test', role: 'resident',
        societyId, isActive: true,
      });
      const login2 = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'booker2@example.com', password: 'TestPass123!' });
      const token2 = login2.body.data.accessToken;

      // Second booking for same slot should fail
      const res = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token2}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 2 });

      expect(res.status).toBe(409);
    });

    it('should allow different machines for same time slot', async () => {
      const machine2 = await Machine.create({
        machineId: 'WD-TEST-002', societyId,
        facilityName: 'Test Laundry', machineName: 'Test Machine 2',
        machineType: 'washer_dryer', capacity: 7, status: 'AVAILABLE',
        isAvailable: true, lastStatusUpdate: new Date(),
      });

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 2);
      const slotDate = futureDate.toISOString().split('T')[0];

      const res1 = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 2 });

      expect(res1.status).toBe(201);

      // Create second user for second machine
      await User.create({
        email: 'booker3@example.com', password: 'TestPass123!',
        firstName: 'B3', lastName: 'T', role: 'resident',
        societyId, isActive: true,
      });
      const login2 = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'booker3@example.com', password: 'TestPass123!' });

      const res2 = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${login2.body.data.accessToken}`)
        .send({ machineId: machine2._id.toString(), slotDate, slotIndex: 2 });

      expect(res2.status).toBe(201);
    });

    it('should reject booking during maintenance period', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 2);
      const slotDate = futureDate.toISOString().split('T')[0];
      const maintStart = new Date(`${slotDate}T00:00:00+05:30`);
      const maintEnd = new Date(maintStart.getTime() + 24 * 60 * 60 * 1000);

      await Maintenance.create({
        machineId, societyId,
        title: 'Test Maintenance', description: 'Testing maintenance block',
        priority: 'high', status: 'SCHEDULED',
        scheduledStart: maintStart,
        scheduledEnd: maintEnd,
        reportedBy: userId,
      });

      const res = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 2 });

      expect(res.status).toBe(409);
    });
  });

  describe('POST /api/v1/bookings/:id/confirm', () => {
    it('should confirm a held booking', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const slotDate = tomorrow.toISOString().split('T')[0];

      const holdRes = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 4 });

      const bookingId = holdRes.body.data._id;

      const res = await request(app)
        .post(`/api/v1/bookings/${bookingId}/confirm`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CONFIRMED');
    });
  });

  describe('POST /api/v1/bookings/:id/cancel', () => {
    it('should cancel a booking', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const slotDate = tomorrow.toISOString().split('T')[0];

      const holdRes = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 5 });

      const bookingId = holdRes.body.data._id;

      const res = await request(app)
        .post(`/api/v1/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ reason: 'Changed my mind' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
    });

    it('should free the slot after cancellation', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const slotDate = tomorrow.toISOString().split('T')[0];

      // Book, then cancel
      const holdRes = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 6 });

      await request(app)
        .post(`/api/v1/bookings/${holdRes.body.data._id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ reason: 'Cancel' });

      // Should be able to rebook the same slot
      const res = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate, slotIndex: 6 });

      expect(res.status).toBe(201);
    });
  });

  describe('GET /api/v1/bookings/my', () => {
    it('should return user bookings', async () => {
      const res = await request(app)
        .get('/api/v1/bookings/my')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  describe('GET /api/v1/bookings/availability/:machineId', () => {
    it('should return available slots', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const date = tomorrow.toISOString().split('T')[0];

      const res = await request(app)
        .get(`/api/v1/bookings/availability/${machineId}`)
        .set('Authorization', `Bearer ${token}`)
        .query({ date });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0]).toHaveProperty('status');
      expect(res.body.data[0]).toHaveProperty('index');
    });
  });

  describe('Active Hold Recovery & Idempotency (Reload / Offline Reconnect)', () => {
    it('should return user active hold via GET /api/v1/bookings/my-active-hold and recover same-user retries idempotently', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 2);
      const slotDate = futureDate.toISOString().split('T')[0];
      const idempotencyKey = 'offline-sync-idem-key-001';

      // 1. Initial hold created (e.g. synced from offline queue)
      const firstRes = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Idempotency-Key', idempotencyKey)
        .send({
          machineId: machineId.toString(),
          slotDate,
          slotIndex: 7,
          idempotencyKey,
        });

      expect(firstRes.status).toBe(201);
      const createdId = firstRes.body.data._id;

      // 2. Refresh recovery endpoint restores the active hold card with machine metadata
      const activeHoldRes = await request(app)
        .get('/api/v1/bookings/my-active-hold')
        .set('Authorization', `Bearer ${token}`);

      expect(activeHoldRes.status).toBe(200);
      expect(activeHoldRes.body.data).toBeTruthy();
      expect(activeHoldRes.body.data._id).toBe(createdId);
      expect(activeHoldRes.body.data.machineId.machineName).toBe('Test Machine 1');

      // 3. Replaying same idempotencyKey returns HTTP 200 and same booking (no duplicate)
      const replayRes = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Idempotency-Key', idempotencyKey)
        .send({
          machineId: machineId.toString(),
          slotDate,
          slotIndex: 7,
          idempotencyKey,
        });

      expect(replayRes.status).toBe(200);
      expect(replayRes.body.meta.isIdempotent).toBe(true);
      expect(replayRes.body.data._id).toBe(createdId);

      // 4. Same user retrying same slot even with a new client key recovers own hold instead of 409 self-conflict
      const sameUserRetryRes = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({
          machineId: machineId.toString(),
          slotDate,
          slotIndex: 7,
          idempotencyKey: 'new-key-after-reload',
        });

      expect(sameUserRetryRes.status).toBe(200);
      expect(sameUserRetryRes.body.meta.isIdempotent).toBe(true);
      expect(sameUserRetryRes.body.data._id).toBe(createdId);

      // 5. Same user can confirm their recovered hold (and idempotently replay confirmation)
      const confirmKey = 'confirm-idem-key-001';
      const confirmRes1 = await request(app)
        .post(`/api/v1/bookings/${createdId}/confirm`)
        .set('Authorization', `Bearer ${token}`)
        .set('X-Idempotency-Key', confirmKey)
        .send({ idempotencyKey: confirmKey });

      expect(confirmRes1.status).toBe(200);
      expect(confirmRes1.body.data.status).toBe('CONFIRMED');

      const confirmRes2 = await request(app)
        .post(`/api/v1/bookings/${createdId}/confirm`)
        .set('Authorization', `Bearer ${token}`)
        .set('X-Idempotency-Key', confirmKey)
        .send({ idempotencyKey: confirmKey });

      expect(confirmRes2.status).toBe(200);
      expect(confirmRes2.body.data._id).toBe(createdId);

      // 6. Active hold should now be cleared once confirmed
      const afterConfirmHold = await request(app)
        .get('/api/v1/bookings/my-active-hold')
        .set('Authorization', `Bearer ${token}`);
      expect(afterConfirmHold.status).toBe(200);
      expect(afterConfirmHold.body.data).toBeNull();
    });
  });

  describe('Booking Validation Rules & Error Messages', () => {
    const toISTDateStr = (daysOffset) => {
      const d = new Date();
      d.setDate(d.getDate() + daysOffset);
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
    };

    it('enforces max 3 active bookings and 7-day advance booking window with explicit 400 messages', async () => {
      const daySevenStr = toISTDateStr(7);

      // Booking on day +7 (e.g. evening slot) is allowed
      const hold7 = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate: daySevenStr, slotIndex: 30 });
      expect(hold7.status).toBe(201);

      // Booking on day +8 (>7 days in advance) fails with explicit 400 message
      const dayEightStr = toISTDateStr(8);

      const tooFarRes = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate: dayEightStr, slotIndex: 10 });
      expect(tooFarRes.status).toBe(400);
      expect(tooFarRes.body.message).toMatch(/more than 7 days in advance/i);

      // Create 2 more active bookings so user reaches limit of 3
      const dayTwoStr = toISTDateStr(2);

      const h2 = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate: dayTwoStr, slotIndex: 12 });
      expect(h2.status).toBe(201);

      const h3 = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate: dayTwoStr, slotIndex: 13 });
      expect(h3.status).toBe(201);

      // 4th active booking must be rejected with explicit max-3 message
      const h4 = await request(app)
        .post('/api/v1/bookings/holds')
        .set('Authorization', `Bearer ${token}`)
        .send({ machineId: machineId.toString(), slotDate: dayTwoStr, slotIndex: 14 });
      expect(h4.status).toBe(400);
      expect(h4.body.message).toMatch(/already have 3 active bookings/i);
    });
  });
});
