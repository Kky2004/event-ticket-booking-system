import request from 'supertest';
import type { Express } from 'express';
import { Prisma } from '../../src/generated/prisma/client';
import type { Event, PrismaClient, User } from '../../src/generated/prisma/client';
import { BookingStatus, Category, Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeBooking, makeEvent, makeUser } from '../helpers/factories';

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

const unauthorized = {
  error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
};

interface ListBody {
  bookings?: { id: string }[];
}

describe('GET /api/bookings/me', () => {
  let prisma: PrismaClient;
  let app: Express;
  let asha: User;
  let ravi: User;
  let rock: Event;
  let jazz: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    asha = await makeUser(prisma);
    ravi = await makeUser(prisma);
    rock = await makeEvent(prisma, {
      eventCode: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: Category.CONCERT,
      dateTime: new Date('2027-03-01T19:30:00.000Z'),
      ticketPrice: new Prisma.Decimal('19.99'),
    });
    jazz = await makeEvent(prisma, {
      eventCode: 'JAZZ-2027',
      dateTime: new Date('2027-04-01T19:30:00.000Z'),
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function listMine(authorization: string) {
    return request(app).get('/api/bookings/me').set('Authorization', authorization);
  }

  function idsOf(body: unknown): string[] | undefined {
    return (body as ListBody).bookings?.map((booking) => booking.id);
  }

  it("returns 200 with only the caller's bookings, newest first", async () => {
    const older = await makeBooking(prisma, asha, rock, {
      bookedAt: new Date('2026-12-01T09:00:00.000Z'),
    });
    const newer = await makeBooking(prisma, asha, jazz, {
      bookedAt: new Date('2026-12-05T09:00:00.000Z'),
    });
    await makeBooking(prisma, ravi, rock, { bookedAt: new Date('2026-12-03T09:00:00.000Z') });

    const response = await listMine(bearerTokenFor(Role.USER, asha.id));

    expect(response.status).toBe(200);
    expect(idsOf(response.body)).toEqual([newer.id, older.id]);
  });

  it('shows each user only their own bookings', async () => {
    const ashas = await makeBooking(prisma, asha, rock);
    const ravis = await makeBooking(prisma, ravi, rock);

    const forAsha = await listMine(bearerTokenFor(Role.USER, asha.id));
    const forRavi = await listMine(bearerTokenFor(Role.USER, ravi.id));

    expect(idsOf(forAsha.body)).toEqual([ashas.id]);
    expect(idsOf(forRavi.body)).toEqual([ravis.id]);
  });

  it('orders bookings with the same bookedAt by id ascending', async () => {
    const sameTime = new Date('2026-12-02T09:00:00.000Z');
    const second = await makeBooking(prisma, asha, rock, {
      id: '20000000-0000-4000-8000-000000000000',
      bookedAt: sameTime,
    });
    const first = await makeBooking(prisma, asha, jazz, {
      id: '10000000-0000-4000-8000-000000000000',
      bookedAt: sameTime,
    });

    const response = await listMine(bearerTokenFor(Role.USER, asha.id));

    expect(idsOf(response.body)).toEqual([first.id, second.id]);
  });

  it('returns each booking with a number totalPrice, ISO dates and an event summary only', async () => {
    const booking = await makeBooking(prisma, asha, rock, {
      tickets: 3,
      totalPrice: new Prisma.Decimal('59.97'),
      bookedAt: new Date('2026-12-01T09:00:00.000Z'),
    });

    const response = await listMine(bearerTokenFor(Role.USER, asha.id));

    expect(response.body).toEqual({
      bookings: [
        {
          id: booking.id,
          eventId: rock.id,
          tickets: 3,
          totalPrice: 59.97,
          status: 'CONFIRMED',
          bookedAt: '2026-12-01T09:00:00.000Z',
          cancelledAt: null,
          event: {
            id: rock.id,
            eventCode: 'ROCK-2027',
            name: 'Rock Night',
            venue: 'City Arena',
            category: 'CONCERT',
            dateTime: '2027-03-01T19:30:00.000Z',
          },
        },
      ],
    });
  });

  it('includes cancelled bookings with cancelledAt as an ISO string', async () => {
    const cancelled = await makeBooking(prisma, asha, rock, {
      status: BookingStatus.CANCELLED,
      cancelledAt: new Date('2026-12-02T08:00:00.000Z'),
    });

    const response = await listMine(bearerTokenFor(Role.USER, asha.id));

    expect(response.body).toMatchObject({
      bookings: [
        { id: cancelled.id, status: 'CANCELLED', cancelledAt: '2026-12-02T08:00:00.000Z' },
      ],
    });
  });

  it('returns 200 { bookings: [] } for a caller with no bookings', async () => {
    await makeBooking(prisma, ravi, rock);

    const response = await listMine(bearerTokenFor(Role.USER, asha.id));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ bookings: [] });
  });

  it('works for an admin too (their own bookings only)', async () => {
    const admin = await makeUser(prisma, Role.ADMIN);
    const adminsBooking = await makeBooking(prisma, admin, jazz);
    await makeBooking(prisma, asha, rock);

    const response = await listMine(bearerTokenFor(Role.ADMIN, admin.id));

    expect(response.status).toBe(200);
    expect(idsOf(response.body)).toEqual([adminsBooking.id]);
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
    ['an expired token', bearerTokenFor(Role.USER, undefined, pastClock)],
  ])('returns 401 UNAUTHORIZED with %s', async (_label, authorization) => {
    await makeBooking(prisma, asha, rock);
    const req = request(app).get('/api/bookings/me');
    const response = await (authorization === undefined
      ? req
      : req.set('Authorization', authorization));

    expect(response.status).toBe(401);
    expect(response.body).toEqual(unauthorized);
  });
});
