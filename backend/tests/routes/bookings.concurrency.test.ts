import request from 'supertest';
import type { Response } from 'supertest';
import { Prisma } from '../../src/generated/prisma/client';
import type { Event, PrismaClient, User } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent, makeUser } from '../helpers/factories';
import { BarrierEventRepository } from '../helpers/fakes/barrierEventRepository';

const NOW = new Date('2026-12-12T10:00:00.000Z');
const fixedClock: Clock = { now: () => NOW };

const insufficientSeatsMessage = 'Not enough seats available for this booking';
const insufficientSeats = {
  error: {
    code: 'INSUFFICIENT_SEATS',
    message: insufficientSeatsMessage,
    details: [{ path: 'tickets', message: insufficientSeatsMessage }],
  },
};

/**
 * Concurrent bookings for the last seats. Every request goes through a barrier on the event
 * lookup, so all of them read the same seat count and pass BookingService's seat check before
 * any of them writes; only the conditional update in PrismaBookingRepository's transaction
 * decides who wins. At most 5 parallel requests, to stay under the connection pool limit.
 */
describe('POST /api/events/:id/book under concurrency', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /**
   * Creates `count` users and an event with `seats` seats, then sends one booking of 1 ticket
   * per user, all at once, through an app whose event lookups wait for each other.
   */
  async function raceForSeats(count: number, seats: number) {
    const users: User[] = [];
    for (let index = 0; index < count; index += 1) {
      users.push(await makeUser(prisma));
    }
    const event: Event = await makeEvent(prisma, {
      dateTime: new Date('2027-03-01T19:30:00.000Z'),
      ticketPrice: new Prisma.Decimal('19.99'),
      seatsAvailable: seats,
    });
    const app = createTestApp(prisma, {
      clock: fixedClock,
      events: new BarrierEventRepository(new PrismaEventRepository(prisma), count, 'findById'),
    });
    const responses: Response[] = await Promise.all(
      users.map((user) =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', bearerTokenFor(Role.USER, user.id))
          .send({ tickets: 1 }),
      ),
    );
    return { users, event, responses };
  }

  async function seatsLeft(event: Event): Promise<number | undefined> {
    return (await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable;
  }

  it('two users racing for the last seat: exactly one 201, one 400 INSUFFICIENT_SEATS', async () => {
    const { users, event, responses } = await raceForSeats(2, 1);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 400]);
    const loser = responses.find((response) => response.status === 400);
    expect(loser?.body).toEqual(insufficientSeats);

    expect(await seatsLeft(event)).toBe(0);
    const rows = await prisma.booking.findMany();
    expect(rows).toHaveLength(1);
    const winnerIndex = responses.findIndex((response) => response.status === 201);
    expect(rows[0]?.userId).toBe(users[winnerIndex]?.id);
  });

  it('five users racing for three seats: exactly three succeed, seats end at 0', async () => {
    const { event, responses } = await raceForSeats(5, 3);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 201, 201, 400, 400]);
    responses
      .filter((response) => response.status === 400)
      .forEach((response) => {
        expect(response.body).toEqual(insufficientSeats);
      });

    expect(await seatsLeft(event)).toBe(0);
    expect(await prisma.booking.count()).toBe(3);
  });
});
