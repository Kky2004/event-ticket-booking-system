import request from 'supertest';
import type { Response } from 'supertest';
import type { Express } from 'express';
import type { Event, PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';
import { BarrierEventRepository } from '../helpers/fakes/barrierEventRepository';

const MAX_SEATS = 2147483647;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

const unauthorized = {
  error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
};
const forbidden = { error: { code: 'FORBIDDEN', message: 'Admin access required' } };
const invalidSeatsMessage = 'Seats must be a whole number from 1 to 2147483647';
const invalidSeats = {
  error: {
    code: 'INVALID_SEATS',
    message: invalidSeatsMessage,
    details: [{ path: 'seats', message: invalidSeatsMessage }],
  },
};
const limitMessage = 'Adding these seats would exceed the maximum number of seats for an event';
const seatsLimitExceeded = {
  error: {
    code: 'SEATS_LIMIT_EXCEEDED',
    message: limitMessage,
    details: [{ path: 'seats', message: limitMessage }],
  },
};

interface EventBody {
  event?: { seatsAvailable?: number };
}

describe('POST /api/events/:id/add-seats', () => {
  let prisma: PrismaClient;
  let app: Express;
  let event: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    event = await makeEvent(prisma, { eventCode: 'ROCK-2027', seatsAvailable: 10 });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function addSeats(
    id: string,
    body: unknown,
    authorization: string = bearerTokenFor(Role.ADMIN),
    target: Express = app,
  ) {
    return request(target)
      .post(`/api/events/${id}/add-seats`)
      .set('Authorization', authorization)
      .send(body as object);
  }

  async function storedEvent(of: Event = event) {
    return prisma.event.findUnique({ where: { id: of.id } });
  }

  async function expectUnchanged(of: Event = event) {
    expect(await storedEvent(of)).toEqual(of);
  }

  describe('success', () => {
    it('returns 200 { event } with the new seat count and every other field unchanged', async () => {
      const response = await addSeats(event.id, { seats: 50 });

      expect(response.status).toBe(200);
      const stored = await storedEvent();
      expect(response.body).toEqual({
        event: {
          ...event,
          ticketPrice: 49.99,
          seatsAvailable: 60,
          dateTime: event.dateTime.toISOString(),
          createdAt: event.createdAt.toISOString(),
          updatedAt: stored?.updatedAt.toISOString(),
        },
      });
    });

    it('updates the database row: 10 + 50 = 60, other columns unchanged', async () => {
      await addSeats(event.id, { seats: 50 });

      expect(await storedEvent()).toEqual({
        ...event,
        seatsAvailable: 60,
        updatedAt: expect.any(Date) as unknown,
      });
    });

    it('reopens a sold-out event: 0 -> 25', async () => {
      const soldOut = await makeEvent(prisma, { seatsAvailable: 0 });

      const response = await addSeats(soldOut.id, { seats: 25 });

      expect(response.status).toBe(200);
      expect((response.body as EventBody).event?.seatsAvailable).toBe(25);
      expect((await storedEvent(soldOut))?.seatsAvailable).toBe(25);
    });

    it('accepts reaching exactly 2147483647 seats', async () => {
      const nearlyFull = await makeEvent(prisma, { seatsAvailable: MAX_SEATS - 50 });

      const response = await addSeats(nearlyFull.id, { seats: 50 });

      expect(response.status).toBe(200);
      expect((await storedEvent(nearlyFull))?.seatsAvailable).toBe(MAX_SEATS);
    });
  });

  describe('rejections (event unchanged)', () => {
    it.each([
      ['0', { seats: 0 }],
      ['2.5', { seats: 2.5 }],
      ['the string "5"', { seats: '5' }],
      ['null', { seats: null }],
      ['missing', {}],
    ])('returns 400 INVALID_SEATS for seats %s', async (_label, body) => {
      const response = await addSeats(event.id, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidSeats);
      await expectUnchanged();
    });

    it('returns 404 NOT_FOUND for an unknown well-formed id', async () => {
      const response = await addSeats(UNKNOWN_ID, { seats: 5 });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Event not found' } });
      await expectUnchanged();
    });

    it('returns 400 INVALID_SEATS, not 404, for invalid seats on an unknown id', async () => {
      const response = await addSeats(UNKNOWN_ID, { seats: 0 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidSeats);
    });

    it('returns 400 VALIDATION_ERROR on id for a malformed id', async () => {
      const response = await addSeats('not-a-uuid', { seats: 5 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: [{ path: 'id', message: 'Event id must be a valid UUID' }],
        },
      });
      await expectUnchanged();
    });

    it('returns 400 VALIDATION_ERROR on body when the body is not a JSON object', async () => {
      const response = await addSeats(event.id, [5]);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: [{ path: 'body', message: 'Request body must be a JSON object' }],
        },
      });
      await expectUnchanged();
    });

    it('returns 400 SEATS_LIMIT_EXCEEDED over 2147483647 seats', async () => {
      const nearlyFull = await makeEvent(prisma, { seatsAvailable: MAX_SEATS - 50 });

      const response = await addSeats(nearlyFull.id, { seats: 51 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(seatsLimitExceeded);
      await expectUnchanged(nearlyFull);
    });
  });

  describe('authentication and authorisation', () => {
    it.each([
      ['no Authorization header', undefined],
      ['a malformed token', 'Bearer not.a.jwt'],
      ['an expired token', bearerTokenFor(Role.ADMIN, undefined, pastClock)],
    ])('returns 401 UNAUTHORIZED with %s', async (_label, authorization) => {
      const req = request(app).post(`/api/events/${event.id}/add-seats`).send({ seats: 5 });
      const response = await (authorization === undefined
        ? req
        : req.set('Authorization', authorization));

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
      await expectUnchanged();
    });

    it('returns 403 FORBIDDEN for a USER', async () => {
      const response = await addSeats(event.id, { seats: 5 }, bearerTokenFor(Role.USER));

      expect(response.status).toBe(403);
      expect(response.body).toEqual(forbidden);
      await expectUnchanged();
    });

    it('checks the token before the id and body: no token, malformed id, bad body -> 401', async () => {
      const response = await request(app).post('/api/events/not-a-uuid/add-seats').send([0]);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
    });

    it('checks the role before the id and body: USER, malformed id, bad body -> 403', async () => {
      const response = await addSeats('not-a-uuid', [0], bearerTokenFor(Role.USER));

      expect(response.status).toBe(403);
      expect(response.body).toEqual(forbidden);
    });
  });

  describe('two admins adding seats at once', () => {
    /**
     * Both requests go through a barrier on the event lookup, so both read the same seat count
     * and pass every service check before either writes; only the atomic, conditional
     * increment in the repository keeps both additions (or enforces the limit).
     */
    async function addInParallel(of: Event, seats: number): Promise<Response[]> {
      const racingApp = createTestApp(prisma, {
        events: new BarrierEventRepository(new PrismaEventRepository(prisma), 2, 'findById'),
      });
      return Promise.all([
        addSeats(of.id, { seats }, bearerTokenFor(Role.ADMIN), racingApp),
        addSeats(of.id, { seats }, bearerTokenFor(Role.ADMIN), racingApp),
      ]);
    }

    it('keeps both additions: 10 + 50 + 50 = 110, never a lost update', async () => {
      const responses = await addInParallel(event, 50);

      expect(responses.map((response) => response.status)).toEqual([200, 200]);
      expect((await storedEvent())?.seatsAvailable).toBe(110);
    });

    it('near the limit, lets exactly one through and rejects the other with SEATS_LIMIT_EXCEEDED', async () => {
      const nearlyFull = await makeEvent(prisma, { seatsAvailable: MAX_SEATS - 60 });

      const responses = await addInParallel(nearlyFull, 50);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
      expect(responses.find((response) => response.status === 400)?.body).toEqual(
        seatsLimitExceeded,
      );
      expect((await storedEvent(nearlyFull))?.seatsAvailable).toBe(MAX_SEATS - 10);
    });
  });
});
