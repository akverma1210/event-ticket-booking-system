import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, AppInstance } from '../src/app';
import { cleanupTempDb, createTempDbPath } from './helpers/testDb';

describe('Authentication API (/api/auth)', () => {
  let dbPath: string;
  let instance: AppInstance;

  beforeEach(() => {
    dbPath = createTempDbPath('auth-test');
    instance = createApp({
      dbPath,
      jwtSecret: 'test-jwt-secret-key-for-tdd',
      adminEmail: 'admin@eventbook.com',
      adminPassword: 'Admin@1234',
      adminSecret: 'super-admin-invite',
    });
  });

  afterEach(() => {
    instance.close();
    cleanupTempDb(dbPath);
  });

  describe('POST /api/auth/register', () => {
    it('registers a new user and returns a JWT token without passwordHash', async () => {
      const res = await request(instance.app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Johnson',
          email: 'alice@example.com',
          password: 'Password123!',
        });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeTypeOf('string');
      expect(res.body.user).toMatchObject({
        name: 'Alice Johnson',
        email: 'alice@example.com',
        role: 'user',
      });
      expect(res.body.user.id).toBeTypeOf('number');
      expect(res.body.user.passwordHash).toBeUndefined();
      expect(res.body.user.password).toBeUndefined();
    });

    it('rejects duplicate email registration (case-insensitive) with 409', async () => {
      await request(instance.app)
        .post('/api/auth/register')
        .send({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'Password123!',
        })
        .expect(201);

      const dupRes = await request(instance.app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Two',
          email: 'ALICE@example.com',
          password: 'Password123!',
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error).toMatch(/already exists/i);
    });

    it('rejects invalid input fields with 400', async () => {
      const badEmail = await request(instance.app)
        .post('/api/auth/register')
        .send({ name: 'Bob', email: 'not-an-email', password: 'Password123' });
      expect(badEmail.status).toBe(400);

      const shortPass = await request(instance.app)
        .post('/api/auth/register')
        .send({ name: 'Bob', email: 'bob@example.com', password: '123' });
      expect(shortPass.status).toBe(400);

      const missingName = await request(instance.app)
        .post('/api/auth/register')
        .send({ name: '  ', email: 'bob@example.com', password: 'Password123' });
      expect(missingName.status).toBe(400);
    });

    it('blocks unauthorized admin role escalation during registration', async () => {
      const res = await request(instance.app)
        .post('/api/auth/register')
        .send({
          name: 'Mallory',
          email: 'mallory@example.com',
          password: 'Password123!',
          role: 'admin',
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/admin/i);
    });

    it('allows admin registration when valid adminSecret is supplied', async () => {
      const res = await request(instance.app)
        .post('/api/auth/register')
        .send({
          name: 'Event Organizer',
          email: 'org@example.com',
          password: 'Password123!',
          role: 'admin',
          adminSecret: 'super-admin-invite',
        });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('admin');
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in an existing user with valid credentials', async () => {
      await request(instance.app)
        .post('/api/auth/register')
        .send({
          name: 'Charlie',
          email: 'charlie@example.com',
          password: 'MySecret99',
        })
        .expect(201);

      const loginRes = await request(instance.app)
        .post('/api/auth/login')
        .send({
          email: 'CHARLIE@example.com',
          password: 'MySecret99',
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.token).toBeTypeOf('string');
      expect(loginRes.body.user).toMatchObject({
        name: 'Charlie',
        email: 'charlie@example.com',
        role: 'user',
      });
    });

    it('allows seeded admin account to log in', async () => {
      const res = await request(instance.app)
        .post('/api/auth/login')
        .send({
          email: 'admin@eventbook.com',
          password: 'Admin@1234',
        });

      expect(res.status).toBe(200);
      expect(res.body.user.role).toBe('admin');
      expect(res.body.token).toBeTypeOf('string');
    });

    it('rejects wrong password or unknown email with 401', async () => {
      await request(instance.app)
        .post('/api/auth/register')
        .send({
          name: 'Charlie',
          email: 'charlie@example.com',
          password: 'MySecret99',
        })
        .expect(201);

      const wrongPass = await request(instance.app)
        .post('/api/auth/login')
        .send({ email: 'charlie@example.com', password: 'WrongPassword' });
      expect(wrongPass.status).toBe(401);

      const unknownEmail = await request(instance.app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'MySecret99' });
      expect(unknownEmail.status).toBe(401);
    });

    it('rejects missing credentials with 400', async () => {
      const res = await request(instance.app)
        .post('/api/auth/login')
        .send({ email: 'charlie@example.com' });
      expect(res.status).toBe(400);
    });
  });

  describe('JWT Protection', () => {
    it('rejects missing or invalid bearer tokens on protected routes with 401', async () => {
      const noHeader = await request(instance.app).get('/api/events');
      expect(noHeader.status).toBe(401);

      const badToken = await request(instance.app)
        .get('/api/events')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badToken.status).toBe(401);
    });
  });
});
