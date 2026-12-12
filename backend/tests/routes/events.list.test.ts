import request from 'supertest';
import type { Express } from 'express';
import { Prisma } from '../../src/generated/prisma/client';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Category, Role } from '../../src/generated/prisma/enums';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A whole-second instant `days` from now. */
function daysFromNow(days: number): Date {
  return new Date(Math.floor((Date.now() + days * DAY_MS) / 1000) * 1000);
}

interface ListBody {
  events: { eventCode: string }[];
}

describe('GET /api/events', () => {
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

  function listEvents(authorization: string = bearerTokenFor(Role.USER)) {
    return request(app).get('/api/events').set('Authorization', authorization);
  }

  /** The listed codes, or undefined if the body has no events list (so assertions report it). */
  function codesOf(body: unknown): string[] | undefined {
    return (body as Partial<ListBody>).events?.map((event) => event.eventCode);
  }

  it('returns only upcoming events, sorted by dateTime ascending', async () => {
    await makeEvent(prisma, { eventCode: 'THIRD', dateTime: daysFromNow(3) });
    await makeEvent(prisma, { eventCode: 'PAST', dateTime: daysFromNow(-1) });
    await makeEvent(prisma, { eventCode: 'FIRST', dateTime: daysFromNow(1) });
    await makeEvent(prisma, { eventCode: 'SECOND', dateTime: daysFromNow(2) });

    const response = await listEvents();

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['FIRST', 'SECOND', 'THIRD']);
  });

  it('orders events at the same dateTime by eventCode', async () => {
    const sameTime = daysFromNow(5);
    await makeEvent(prisma, { eventCode: 'B-CODE', dateTime: sameTime });
    await makeEvent(prisma, { eventCode: 'A-CODE', dateTime: sameTime });

    const response = await listEvents();

    expect(codesOf(response.body)).toEqual(['A-CODE', 'B-CODE']);
  });

  it('still lists a sold-out event', async () => {
    await makeEvent(prisma, { eventCode: 'SOLD-OUT', seatsAvailable: 0 });

    const response = await listEvents();

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['SOLD-OUT']);
  });

  it('returns 200 with an empty list when nothing is upcoming', async () => {
    await makeEvent(prisma, { dateTime: daysFromNow(-2) });

    const response = await listEvents();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it('serialises each event like POST does: ticketPrice as a number, dateTime as ISO', async () => {
    const dateTime = daysFromNow(10);
    const stored = await makeEvent(prisma, {
      eventCode: 'JAZZ-2027',
      name: 'Jazz Evening',
      venue: 'Blue Hall',
      category: Category.THEATRE,
      dateTime,
      ticketPrice: new Prisma.Decimal('19.99'),
      seatsAvailable: 42,
    });

    const response = await listEvents();

    expect(response.body).toEqual({
      events: [
        {
          id: stored.id,
          eventCode: 'JAZZ-2027',
          name: 'Jazz Evening',
          venue: 'Blue Hall',
          category: 'THEATRE',
          dateTime: dateTime.toISOString(),
          ticketPrice: 19.99,
          seatsAvailable: 42,
          createdAt: stored.createdAt.toISOString(),
          updatedAt: stored.updatedAt.toISOString(),
        },
      ],
    });
  });

  it.each([[Role.USER], [Role.ADMIN]])('returns 200 for a %s token', async (role) => {
    await makeEvent(prisma);

    const response = await listEvents(bearerTokenFor(role));

    expect(response.status).toBe(200);
    expect((response.body as ListBody).events).toHaveLength(1);
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
  ])('returns 401 UNAUTHORIZED for %s', async (_case, authorization) => {
    const response = await request(app)
      .get('/api/events')
      .set(authorization === undefined ? {} : { Authorization: authorization });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
    });
  });
});
