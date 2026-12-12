import request from 'supertest';
import type { Express } from 'express';
import { Prisma } from '../../src/generated/prisma/client';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A whole-second instant `days` from now, so it round-trips through ISO strings exactly. */
function daysFromNow(days: number): Date {
  return new Date(Math.floor((Date.now() + days * DAY_MS) / 1000) * 1000);
}

describe('POST /api/events (admin)', () => {
  const dateTime = daysFromNow(30);
  const body = {
    eventCode: ' rock-2027 ',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'CONCERT',
    dateTime: dateTime.toISOString(),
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

  function createEvent(payload: object = body) {
    return request(app)
      .post('/api/events')
      .set('Authorization', bearerTokenFor(Role.ADMIN))
      .send(payload);
  }

  it('returns 201 with the created event, code normalised and price as a number', async () => {
    const response = await createEvent();

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      event: {
        id: expect.any(String) as string,
        eventCode: 'ROCK-2027',
        name: 'Rock Night',
        venue: 'City Arena',
        category: 'CONCERT',
        dateTime: dateTime.toISOString(),
        ticketPrice: 49.99,
        seatsAvailable: 200,
        createdAt: expect.any(String) as string,
        updatedAt: expect.any(String) as string,
      },
    });
  });

  it('stores the event with the exact decimal ticket price', async () => {
    await createEvent();

    const stored = await prisma.event.findUnique({ where: { eventCode: 'ROCK-2027' } });
    expect(stored).not.toBeNull();
    expect(stored).toMatchObject({
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      dateTime,
      seatsAvailable: 200,
    });
    expect(stored?.ticketPrice).toBeInstanceOf(Prisma.Decimal);
    expect(stored?.ticketPrice.toFixed(2)).toBe('49.99');
  });

  it('returns 400 VALIDATION_ERROR on dateTime for an event in the past', async () => {
    const response = await createEvent({ ...body, dateTime: daysFromNow(-1).toISOString() });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: [{ path: 'dateTime', message: 'Event date and time must be in the future' }],
      },
    });
    expect(await prisma.event.count()).toBe(0);
  });
});
