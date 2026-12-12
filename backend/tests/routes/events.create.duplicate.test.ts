import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { BarrierEventRepository } from '../helpers/fakes/barrierEventRepository';

const DAY_MS = 24 * 60 * 60 * 1000;

const eventCodeTaken = {
  error: { code: 'EVENT_CODE_TAKEN', message: 'An event with this event code already exists' },
};

describe('POST /api/events with an event code that is already taken', () => {
  const body = {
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

  function postEvent(target: Express, eventCode: string) {
    return request(target)
      .post('/api/events')
      .set('Authorization', bearerTokenFor(Role.ADMIN))
      .send({ ...body, eventCode });
  }

  it('returns 409 EVENT_CODE_TAKEN for a later code differing only in case and spaces', async () => {
    const first = await postEvent(app, 'ROCK-2027');
    expect(first.status).toBe(201);

    const second = await postEvent(app, '  rock-2027 ');

    expect(second.status).toBe(409);
    expect(second.body).toEqual(eventCodeTaken);
    expect(await prisma.event.count()).toBe(1);
  });

  it('lets exactly one of two simultaneous creates win; the other gets 409', async () => {
    // Both requests pass the service's findByCode check before either inserts, so only
    // the database unique constraint (Prisma P2002) can reject the second one.
    const racingApp = createTestApp(prisma, {
      events: new BarrierEventRepository(new PrismaEventRepository(prisma), 2),
    });

    const responses = await Promise.all([
      postEvent(racingApp, 'RACE-2027'),
      postEvent(racingApp, 'race-2027'),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body).toEqual(eventCodeTaken);
    expect(await prisma.event.count()).toBe(1);
  });
});
