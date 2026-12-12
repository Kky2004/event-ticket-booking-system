import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';

const DAY_MS = 24 * 60 * 60 * 1000;

const unauthorized = {
  error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
};
const forbidden = { error: { code: 'FORBIDDEN', message: 'Admin access required' } };

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

describe('POST /api/events authentication and authorisation', () => {
  const validBody = {
    eventCode: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'CONCERT',
    dateTime: new Date(Math.floor((Date.now() + 30 * DAY_MS) / 1000) * 1000).toISOString(),
    ticketPrice: 49.99,
    seatsAvailable: 200,
  };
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

  function postEvent(authorization: string | undefined, body: object = validBody) {
    const pending = request(app).post('/api/events');
    if (authorization !== undefined) {
      void pending.set('Authorization', authorization);
    }
    return pending.send(body);
  }

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
    ['an expired token', bearerTokenFor(Role.ADMIN, undefined, pastClock)],
  ])('returns 401 UNAUTHORIZED for %s and stores nothing', async (_case, authorization) => {
    const response = await postEvent(authorization);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(unauthorized);
    expect(await prisma.event.count()).toBe(0);
  });

  it('returns 403 FORBIDDEN for a USER with a valid body and stores nothing', async () => {
    const response = await postEvent(bearerTokenFor(Role.USER));

    expect(response.status).toBe(403);
    expect(response.body).toEqual(forbidden);
    expect(await prisma.event.count()).toBe(0);
  });

  it('checks authentication before the body: no token and an invalid body gives 401, not 400', async () => {
    const response = await postEvent(undefined, { eventCode: 42, category: 'OPERA' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual(unauthorized);
    expect(await prisma.event.count()).toBe(0);
  });
});
