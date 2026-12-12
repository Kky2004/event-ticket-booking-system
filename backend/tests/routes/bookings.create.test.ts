import request from 'supertest';
import type { Express } from 'express';
import { Prisma } from '../../src/generated/prisma/client';
import type { Event, PrismaClient, User } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent, makeUser } from '../helpers/factories';

const NOW = new Date('2026-12-12T10:00:00.000Z');
const fixedClock: Clock = { now: () => NOW };
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

const unauthorized = {
  error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
};
const invalidTicketsMessage = 'Tickets must be a whole number from 1 to 2147483647';
const invalidTickets = {
  error: {
    code: 'INVALID_TICKETS',
    message: invalidTicketsMessage,
    details: [{ path: 'tickets', message: invalidTicketsMessage }],
  },
};
const insufficientSeatsMessage = 'Not enough seats available for this booking';
const insufficientSeats = {
  error: {
    code: 'INSUFFICIENT_SEATS',
    message: insufficientSeatsMessage,
    details: [{ path: 'tickets', message: insufficientSeatsMessage }],
  },
};

describe('POST /api/events/:id/book', () => {
  let prisma: PrismaClient;
  let app: Express;
  let user: User;
  let event: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma, { clock: fixedClock });
  });

  beforeEach(async () => {
    await resetDb(prisma);
    user = await makeUser(prisma);
    event = await makeEvent(prisma, {
      dateTime: new Date('2027-03-01T19:30:00.000Z'),
      ticketPrice: new Prisma.Decimal('19.99'),
      seatsAvailable: 10,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function book(
    eventId: string,
    body: unknown,
    authorization: string = bearerTokenFor(Role.USER, user.id),
  ) {
    return request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', authorization)
      .send(body as object);
  }

  /** No booking row exists and the event row is exactly as created. */
  async function expectNothingWritten(stored: Event = event) {
    expect(await prisma.booking.count()).toBe(0);
    expect(await prisma.event.findUnique({ where: { id: stored.id } })).toEqual(stored);
  }

  describe('success', () => {
    it('returns 201 with the booking: totalPrice as a number, bookedAt from the clock', async () => {
      const response = await book(event.id, { tickets: 3 });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        booking: {
          id: expect.any(String) as unknown,
          userId: user.id,
          eventId: event.id,
          tickets: 3,
          totalPrice: 59.97,
          status: 'CONFIRMED',
          bookedAt: NOW.toISOString(),
          cancelledAt: null,
        },
      });
    });

    it('stores one CONFIRMED row with totalPrice exactly 59.97 (19.99 x 3)', async () => {
      const response = await book(event.id, { tickets: 3 });

      const rows = await prisma.booking.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: (response.body as { booking?: { id?: string } }).booking?.id,
        userId: user.id,
        eventId: event.id,
        tickets: 3,
        status: 'CONFIRMED',
        bookedAt: NOW,
        cancelledAt: null,
      });
      expect(rows[0]?.totalPrice.toFixed(2)).toBe('59.97');
      expect(rows[0]?.totalPrice.equals(new Prisma.Decimal('59.97'))).toBe(true);
    });

    it('decrements the event seats in the database', async () => {
      await book(event.id, { tickets: 3 });

      expect((await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable).toBe(7);
    });

    it('lets an admin book too', async () => {
      const admin = await makeUser(prisma, Role.ADMIN);

      const response = await book(event.id, { tickets: 1 }, bearerTokenFor(Role.ADMIN, admin.id));

      expect(response.status).toBe(201);
      expect(await prisma.booking.count()).toBe(1);
    });
  });

  describe('rejections (nothing written)', () => {
    it.each([
      ['0', { tickets: 0 }],
      ['2.5', { tickets: 2.5 }],
      ['the string "2"', { tickets: '2' }],
      ['null', { tickets: null }],
      ['missing', {}],
    ])('returns 400 INVALID_TICKETS for tickets %s', async (_label, body) => {
      const response = await book(event.id, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidTickets);
      await expectNothingWritten();
    });

    it('returns 400 INSUFFICIENT_SEATS for more tickets than seats left', async () => {
      const response = await book(event.id, { tickets: 11 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(insufficientSeats);
      await expectNothingWritten();
    });

    it('returns 400 INSUFFICIENT_SEATS for a sold-out event', async () => {
      const soldOut = await makeEvent(prisma, {
        dateTime: new Date('2027-03-01T19:30:00.000Z'),
        seatsAvailable: 0,
      });

      const response = await book(soldOut.id, { tickets: 1 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(insufficientSeats);
      await expectNothingWritten(soldOut);
    });

    it('returns 400 EVENT_ALREADY_STARTED for an event starting exactly now', async () => {
      const started = await makeEvent(prisma, { dateTime: NOW, seatsAvailable: 10 });

      const response = await book(started.id, { tickets: 1 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'EVENT_ALREADY_STARTED', message: 'This event has already started' },
      });
      await expectNothingWritten(started);
    });

    it('returns 404 NOT_FOUND for an unknown well-formed id', async () => {
      const response = await book(UNKNOWN_ID, { tickets: 1 });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Event not found' } });
      await expectNothingWritten();
    });

    it('returns 400 INVALID_TICKETS, not 404, for invalid tickets on an unknown event', async () => {
      const response = await book(UNKNOWN_ID, { tickets: 0 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidTickets);
      await expectNothingWritten();
    });

    it('returns 400 VALIDATION_ERROR on id for a malformed id', async () => {
      const response = await book('not-a-uuid', { tickets: 1 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: [{ path: 'id', message: 'Event id must be a valid UUID' }],
        },
      });
      await expectNothingWritten();
    });

    it('returns 400 VALIDATION_ERROR on body when the body is not a JSON object', async () => {
      const response = await book(event.id, [3]);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: [{ path: 'body', message: 'Request body must be a JSON object' }],
        },
      });
      await expectNothingWritten();
    });
  });

  describe('authentication', () => {
    it.each([
      ['no Authorization header', undefined],
      ['a malformed token', 'Bearer not.a.jwt'],
      ['an expired token', bearerTokenFor(Role.USER, undefined, pastClock)],
    ])('returns 401 UNAUTHORIZED with %s', async (_label, authorization) => {
      const req = request(app).post(`/api/events/${event.id}/book`).send({ tickets: 1 });
      const response = await (authorization === undefined
        ? req
        : req.set('Authorization', authorization));

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
      await expectNothingWritten();
    });

    it('checks the token before the id: no token and a malformed id -> 401', async () => {
      const response = await request(app).post('/api/events/not-a-uuid/book').send({ tickets: 1 });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
    });

    it('returns 401 UNAUTHORIZED for a valid token whose user was deleted, and writes nothing', async () => {
      const gone = await makeUser(prisma);
      await prisma.user.delete({ where: { id: gone.id } });

      const response = await book(event.id, { tickets: 1 }, bearerTokenFor(Role.USER, gone.id));

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
      await expectNothingWritten();
    });
  });
});
