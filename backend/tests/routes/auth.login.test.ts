import jwt from 'jsonwebtoken';
import type { JwtPayload } from 'jsonwebtoken';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../src/app';
import { loadConfig } from '../../src/config/env';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { systemClock } from '../../src/lib/clock';
import { PrismaBookingRepository } from '../../src/repositories/prismaBooking.repository';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { PrismaUserRepository } from '../../src/repositories/prismaUser.repository';
import { BcryptPasswordHasher } from '../../src/services/security/bcryptPasswordHasher';
import { JwtTokenService } from '../../src/services/security/tokenService';
import { createTestPrismaClient, resetDb } from '../helpers/db';

interface ErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

describe('POST /api/auth/login', () => {
  const account = { email: 'asha@example.com', name: 'Asha', password: 'S3cure!pass' };
  const config = loadConfig(process.env);
  let prisma: PrismaClient;
  let passwordHasher: BcryptPasswordHasher;
  let app: Express;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    passwordHasher = new BcryptPasswordHasher(config.bcryptRounds);
    app = createApp({
      users: new PrismaUserRepository(prisma),
      passwordHasher,
      tokenService: new JwtTokenService(config.jwtSecret, config.jwtExpiresIn, systemClock),
      events: new PrismaEventRepository(prisma),
      bookings: new PrismaBookingRepository(prisma),
      clock: systemClock,
    });
  });

  beforeEach(async () => {
    await resetDb(prisma);
    const registered = await request(app).post('/api/auth/register').send(account);
    expect(registered.status).toBe(201);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function login(body: object) {
    return request(app).post('/api/auth/login').send(body);
  }

  describe('with valid credentials', () => {
    it('returns 200 with a token and the user, without the password hash', async () => {
      const response = await login({ email: account.email, password: account.password });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        token: expect.any(String) as string,
        user: {
          id: expect.any(String) as string,
          email: 'asha@example.com',
          name: 'Asha',
          role: 'USER',
          createdAt: expect.any(String) as string,
        },
      });
      expect(response.text).not.toContain('passwordHash');
      expect(response.text).not.toContain(account.password);
    });

    it('returns an HS256 token for the user id and role that has not expired', async () => {
      const response = await login({ email: account.email, password: account.password });
      expect(response.status).toBe(200);
      const body = response.body as { token?: string; user?: { id: string } };
      const stored = await prisma.user.findUnique({ where: { email: account.email } });

      // Verified with the real TokenService (HS256 only, expiry checked against the clock).
      const verifier = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn, systemClock);
      const claims = verifier.verify(body.token ?? '');

      expect(claims).toEqual({ sub: stored?.id, role: 'USER' });
      expect(claims.sub).toBe(body.user?.id);
      const { exp } = jwt.decode(body.token ?? '') as JwtPayload;
      expect(exp).toBeGreaterThan(Date.now() / 1000);
    });

    it('accepts the email in a different case and with surrounding spaces', async () => {
      const response = await login({ email: '  ASHA@Example.com ', password: account.password });

      expect(response.status).toBe(200);
      expect((response.body as { user?: { email: string } }).user?.email).toBe('asha@example.com');
    });

    it('does not enforce the registration minimum length at login', async () => {
      const response = await login({ email: account.email, password: 'short' });

      expect(response.status).toBe(401);
    });
  });

  describe('with invalid credentials', () => {
    const invalidCredentials = {
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    };

    it('returns 401 INVALID_CREDENTIALS for a wrong password', async () => {
      const response = await login({ email: account.email, password: 'Wr0ng!password' });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(invalidCredentials);
    });

    it('returns an identical 401 response for an unknown email', async () => {
      const wrongPassword = await login({ email: account.email, password: 'Wr0ng!password' });
      const unknownEmail = await login({ email: 'nobody@example.com', password: account.password });

      expect(unknownEmail.status).toBe(401);
      expect(unknownEmail.body).toEqual(invalidCredentials);
      expect(unknownEmail.body).toEqual(wrongPassword.body);
    });
  });

  describe('with an invalid request (400, never reaching the service)', () => {
    let compareSpy: jest.SpyInstance;

    beforeEach(() => {
      compareSpy = jest.spyOn(passwordHasher, 'compare');
    });

    function expectValidationError(response: request.Response, path: string): void {
      expect(response.status).toBe(400);
      const body = response.body as ErrorBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect((body.error.details ?? []).map((detail) => detail.path)).toContain(path);
      expect(compareSpy).not.toHaveBeenCalled();
    }

    it('rejects a missing body', async () => {
      expectValidationError(await request(app).post('/api/auth/login'), 'body');
    });

    it('rejects an empty object', async () => {
      const response = await login({});

      expectValidationError(response, 'email');
      expectValidationError(response, 'password');
    });

    it('rejects a badly formatted email without echoing the password', async () => {
      const response = await login({ email: 'not-an-email', password: account.password });

      expectValidationError(response, 'email');
      expect(response.text).not.toContain(account.password);
    });

    it('rejects an empty password', async () => {
      expectValidationError(await login({ email: account.email, password: '' }), 'password');
    });

    it('rejects a non-string password without echoing it', async () => {
      const response = await login({ email: account.email, password: 12345678 });

      expectValidationError(response, 'password');
      expect(response.text).not.toContain('12345678');
    });

    it('rejects a password longer than 72 bytes without echoing it', async () => {
      const password = 'P'.repeat(73);

      const response = await login({ email: account.email, password });

      expectValidationError(response, 'password');
      expect(response.text).not.toContain(password);
    });

    it('rejects malformed JSON with 400 INVALID_JSON', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"email": ');

      expect(response.status).toBe(400);
      expect((response.body as ErrorBody).error.code).toBe('INVALID_JSON');
      expect(compareSpy).not.toHaveBeenCalled();
    });
  });
});
