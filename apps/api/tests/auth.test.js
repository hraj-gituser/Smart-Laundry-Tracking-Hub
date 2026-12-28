/**
 * @file Auth API Tests
 */


const request = require('supertest');
const app = require('../src/app');
const { setupTestDB, clearTestDB, teardownTestDB } = require('./setup');
const User = require('../src/modules/users/user.model');
const bcrypt = require('bcryptjs');

describe('Auth API', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  describe('POST /api/v1/auth/register', () => {
    it('should register a new user', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          password: 'TestPass123!',
          firstName: 'Test',
          lastName: 'User',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('accessToken');
    });

    it('should reject duplicate email', async () => {
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          password: 'TestPass123!',
          firstName: 'Test',
          lastName: 'User',
        });

      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          password: 'TestPass123!',
          firstName: 'Test',
          lastName: 'User2',
        });

      expect(res.status).toBe(409);
    });

    it('should reject weak password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          password: '123',
          firstName: 'Test',
          lastName: 'User',
        });

      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    beforeEach(async () => {
      const hash = await bcrypt.hash('TestPass123!', 12);
      await User.create({
        email: 'login@example.com',
        password: hash,
        firstName: 'Login',
        lastName: 'Test',
        role: 'resident',
        isActive: true,
      });
    });

    it('should login with valid credentials', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'login@example.com',
          password: 'TestPass123!',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('accessToken');
    });

    it('should reject invalid password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'login@example.com',
          password: 'WrongPassword!',
        });

      expect(res.status).toBe(401);
    });

    it('should reject non-existent user', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'TestPass123!',
        });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should return user profile with valid token', async () => {
      const registerRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'me@example.com',
          password: 'TestPass123!',
          firstName: 'Me',
          lastName: 'Test',
        });

      const token = registerRes.body.data.accessToken;

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.email).toBe('me@example.com');
    });

    it('should reject request without token', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
    });
  });

  describe('Role-based authorization', () => {
    it('should deny resident access to admin routes', async () => {
      const registerRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'resident@example.com',
          password: 'TestPass123!',
          firstName: 'Resident',
          lastName: 'Test',
        });

      const token = registerRes.body.data.accessToken;

      const res = await request(app)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });
  });

  describe('CSRF Protection, Redis JTI Blocklist & Session Revocation', () => {
    it('should block /auth/refresh without CSRF header or from untrusted origin', async () => {
      const reg = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'csrf@example.com',
          password: 'TestPass123!',
          firstName: 'Csrf',
          lastName: 'User',
        });

      const cookies = reg.headers['set-cookie'];

      // Missing custom X-Requested-With header -> 403 CSRF_HEADER_MISSING
      const noHeaderRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookies);
      expect(noHeaderRes.status).toBe(403);
      expect(noHeaderRes.body.code).toBe('CSRF_HEADER_MISSING');

      // Untrusted Origin -> 403 CSRF_ORIGIN_DENIED
      const badOriginRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'https://evil-attacker.com')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', cookies);
      expect(badOriginRes.status).toBe(403);
      expect(badOriginRes.body.code).toBe('CSRF_ORIGIN_DENIED');

      // Valid request with custom header -> 200 and rotated token
      const okRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', cookies);
      expect(okRes.status).toBe(200);
      expect(okRes.body.data).toHaveProperty('accessToken');
    });

    it('should blacklist access token in Redis with TTL and revoke session on logout', async () => {
      const jwt = require('jsonwebtoken');
      const redisConfig = require('../src/config/redis');

      const reg = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'logout@example.com',
          password: 'TestPass123!',
          firstName: 'Logout',
          lastName: 'User',
        });

      const token = reg.body.data.accessToken;
      const decoded = jwt.decode(token);
      expect(decoded).toHaveProperty('jti');
      expect(decoded).toHaveProperty('sessionId');

      const cookies = reg.headers['set-cookie'];

      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${token}`)
        .set('Cookie', cookies);

      expect(logoutRes.status).toBe(200);

      // Verify Redis stored the jti with a positive TTL
      const redis = redisConfig.getRedis();
      const ttl = await redis.ttl(`bl:jti:${decoded.jti}`);
      expect(ttl).toBeGreaterThan(0);

      // Exposed access token must now be rejected immediately
      const meAfterLogout = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meAfterLogout.status).toBe(401);
      expect(meAfterLogout.body.code).toBe('AUTH_TOKEN_REVOKED');
    });

    it('should revoke all device sessions and access tokens on logout-all', async () => {
      const reg = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'logoutall@example.com',
          password: 'TestPass123!',
          firstName: 'Multi',
          lastName: 'Device',
        });

      const device1Token = reg.body.data.accessToken;

      const login2 = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'logoutall@example.com',
          password: 'TestPass123!',
        });

      const device2Token = login2.body.data.accessToken;
      const device2Cookies = login2.headers['set-cookie'];

      // Device 1 calls logout-all
      const logoutAllRes = await request(app)
        .post('/api/v1/auth/logout-all')
        .set('Authorization', `Bearer ${device1Token}`);
      expect(logoutAllRes.status).toBe(200);

      // Both Device 1 and Device 2 access tokens must immediately be rejected
      const me1 = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${device1Token}`);
      const me2 = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${device2Token}`);
      expect(me1.status).toBe(401);
      expect(me2.status).toBe(401);

      // Device 2 refresh cookie must also fail
      const refresh2 = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', device2Cookies);
      expect(refresh2.status).toBe(401);

      // Fresh login afterwards should succeed cleanly
      const login3 = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'logoutall@example.com',
          password: 'TestPass123!',
        });
      expect(login3.status).toBe(200);
      const me3 = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${login3.body.data.accessToken}`);
      expect(me3.status).toBe(200);
    });
  });
});
