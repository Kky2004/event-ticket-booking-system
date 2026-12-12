import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createApp } from '../../src/app';
import { systemClock } from '../../src/lib/clock';
import { PrismaBookingRepository } from '../../src/repositories/prismaBooking.repository';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { PrismaUserRepository } from '../../src/repositories/prismaUser.repository';
import { createTestApp } from '../helpers/app';
import { BarrierPasswordHasher } from '../helpers/fakes/barrierPasswordHasher';
import { FakeTokenService } from '../helpers/fakes/fakeTokenService';
import { createTestPrismaClient, resetDb } from '../helpers/db';

describe('POST /api/auth/register with an email that is already taken', () => {
  let prisma: PrismaClient;
  let app: Express;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function register(email: string) {
    return request(app)
      .post('/api/auth/register')
      .send({ email, name: 'Asha', password: 'S3cure!pass' });
  }

  const emailTaken = {
    error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' },
  };

  it('returns 409 EMAIL_TAKEN for a later registration differing only in case', async () => {
    expect((await register('Asha@Example.com')).status).toBe(201);

    const second = await register('asha@example.com');

    expect(second.status).toBe(409);
    expect(second.body).toEqual(emailTaken);
    expect(await prisma.user.count()).toBe(1);
  });

  it('lets exactly one of two simultaneous registrations win; the other gets 409', async () => {
    // Both requests pass the service's findByEmail check before either inserts, so only
    // the database unique constraint (Prisma P2002) can reject the second one.
    const racingApp = createApp({
      users: new PrismaUserRepository(prisma),
      passwordHasher: new BarrierPasswordHasher(2),
      tokenService: new FakeTokenService(),
      events: new PrismaEventRepository(prisma),
      bookings: new PrismaBookingRepository(prisma),
      clock: systemClock,
    });
    const registerRacing = () =>
      request(racingApp)
        .post('/api/auth/register')
        .send({ email: 'race@example.com', name: 'Asha', password: 'S3cure!pass' });

    const responses = await Promise.all([registerRacing(), registerRacing()]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body).toEqual(emailTaken);
    expect(await prisma.user.count()).toBe(1);
  });
});
