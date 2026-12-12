import request from 'supertest';
import type { Response } from 'supertest';
import type { Express } from 'express';
import type { Booking, Event, PrismaClient, User } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { PrismaBookingRepository } from '../../src/repositories/prismaBooking.repository';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeBooking, makeEvent, makeUser } from '../helpers/factories';
import { BarrierBookingRepository } from '../helpers/fakes/barrierBookingRepository';

const NOW = new Date('2026-12-12T10:00:00.000Z');
const fixedClock: Clock = { now: () => NOW };
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

const unauthorized = {
  error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
};
const notOwner = {
  error: { code: 'NOT_BOOKING_OWNER', message: 'You can only cancel your own bookings' },
};
const alreadyCancelled = {
  error: { code: 'BOOKING_ALREADY_CANCELLED', message: 'This booking is already cancelled' },
};

describe('POST /api/bookings/:id/cancel', () => {
  let prisma: PrismaClient;
  let app: Express;
  let owner: User;
  let event: Event;
  let booking: Booking;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma, { clock: fixedClock });
  });

  beforeEach(async () => {
    await resetDb(prisma);
    owner = await makeUser(prisma);
    event = await makeEvent(prisma, {
      dateTime: new Date('2027-03-01T19:30:00.000Z'),
      seatsAvailable: 7,
    });
    booking = await makeBooking(prisma, owner, event, { tickets: 3 });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function cancel(
    id: string,
    authorization: string = bearerTokenFor(Role.USER, owner.id),
    target: Express = app,
  ) {
    return request(target).post(`/api/bookings/${id}/cancel`).set('Authorization', authorization);
  }

  async function seatsLeft(of: Event = event): Promise<number | undefined> {
    return (await prisma.event.findUnique({ where: { id: of.id } }))?.seatsAvailable;
  }

  /** The booking row and the event's seats are exactly as before the request. */
  async function expectNothingChanged(stored: Booking = booking, of: Event = event) {
    expect(await prisma.booking.findUnique({ where: { id: stored.id } })).toEqual(stored);
    expect(await prisma.event.findUnique({ where: { id: of.id } })).toEqual(of);
  }

  describe('success', () => {
    it('returns 200 with the cancelled booking in the book response shape', async () => {
      const response = await cancel(booking.id);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        booking: {
          id: booking.id,
          userId: owner.id,
          eventId: event.id,
          tickets: 3,
          totalPrice: 49.99,
          status: 'CANCELLED',
          bookedAt: booking.bookedAt.toISOString(),
          cancelledAt: NOW.toISOString(),
        },
      });
    });

    it('stores status CANCELLED and cancelledAt from the clock', async () => {
      await cancel(booking.id);

      expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toMatchObject({
        status: 'CANCELLED',
        cancelledAt: NOW,
        tickets: 3,
      });
    });

    it("gives the booking's tickets back to the event in the database (7 -> 10)", async () => {
      await cancel(booking.id);

      expect(await seatsLeft()).toBe(10);
    });
  });

  describe('rejections (nothing changed)', () => {
    it('returns 404 NOT_FOUND for an unknown well-formed id', async () => {
      const response = await cancel(UNKNOWN_ID);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Booking not found' } });
      await expectNothingChanged();
    });

    it('returns 400 VALIDATION_ERROR on id for a malformed id', async () => {
      const response = await cancel('not-a-uuid');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: [{ path: 'id', message: 'Booking id must be a valid UUID' }],
        },
      });
      await expectNothingChanged();
    });

    it.each([
      ['another user', Role.USER],
      ['an admin who did not make the booking', Role.ADMIN],
    ])('returns 403 NOT_BOOKING_OWNER for %s', async (_label, role) => {
      const other = await makeUser(prisma, role);

      const response = await cancel(booking.id, bearerTokenFor(role, other.id));

      expect(response.status).toBe(403);
      expect(response.body).toEqual(notOwner);
      await expectNothingChanged();
    });

    it('returns 409 BOOKING_ALREADY_CANCELLED on a second cancel, seats returned only once', async () => {
      expect((await cancel(booking.id)).status).toBe(200);
      const afterFirst = await prisma.booking.findUnique({ where: { id: booking.id } });

      const response = await cancel(booking.id);

      expect(response.status).toBe(409);
      expect(response.body).toEqual(alreadyCancelled);
      expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toEqual(afterFirst);
      expect(await seatsLeft()).toBe(10);
    });

    it('returns 400 EVENT_ALREADY_STARTED for an event starting exactly now', async () => {
      const started = await makeEvent(prisma, { dateTime: NOW, seatsAvailable: 5 });
      const onStarted = await makeBooking(prisma, owner, started, { tickets: 2 });

      const response = await cancel(onStarted.id);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'EVENT_ALREADY_STARTED', message: 'This event has already started' },
      });
      await expectNothingChanged(onStarted, started);
    });
  });

  describe('authentication', () => {
    it.each([
      ['no Authorization header', undefined],
      ['a malformed token', 'Bearer not.a.jwt'],
      ['an expired token', bearerTokenFor(Role.USER, undefined, pastClock)],
    ])('returns 401 UNAUTHORIZED with %s', async (_label, authorization) => {
      const req = request(app).post(`/api/bookings/${booking.id}/cancel`);
      const response = await (authorization === undefined
        ? req
        : req.set('Authorization', authorization));

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
      await expectNothingChanged();
    });

    it('checks the token before the id: no token and a malformed id -> 401', async () => {
      const response = await request(app).post('/api/bookings/not-a-uuid/cancel');

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
    });
  });

  describe('two parallel cancels of the same booking', () => {
    /**
     * Both requests go through a barrier on the booking lookup, so both read it as CONFIRMED
     * and pass every service check before either writes; only the conditional update in the
     * transaction can stop the second.
     */
    async function cancelTwiceInParallel(): Promise<Response[]> {
      const racingApp = createTestApp(prisma, {
        clock: fixedClock,
        bookings: new BarrierBookingRepository(new PrismaBookingRepository(prisma), 2),
      });
      return Promise.all([
        cancel(booking.id, bearerTokenFor(Role.USER, owner.id), racingApp),
        cancel(booking.id, bearerTokenFor(Role.USER, owner.id), racingApp),
      ]);
    }

    it('gives exactly one 200 and one 409 BOOKING_ALREADY_CANCELLED', async () => {
      const responses = await cancelTwiceInParallel();

      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
      expect(responses.find((response) => response.status === 409)?.body).toEqual(alreadyCancelled);
    });

    it('returns the seats exactly once (7 -> 10) and stores one cancellation', async () => {
      await cancelTwiceInParallel();

      expect(await seatsLeft()).toBe(10);
      expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toMatchObject({
        status: 'CANCELLED',
        cancelledAt: NOW,
      });
    });
  });
});
