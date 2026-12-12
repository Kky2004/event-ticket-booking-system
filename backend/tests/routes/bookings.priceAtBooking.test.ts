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

interface BookingBody {
  booking?: { id?: string; totalPrice?: number };
}

describe('POST /api/events/:id/book uses the price at booking time', () => {
  let prisma: PrismaClient;
  let app: Express;
  let user: User;
  let admin: User;
  let event: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma, { clock: fixedClock });
  });

  beforeEach(async () => {
    await resetDb(prisma);
    user = await makeUser(prisma);
    admin = await makeUser(prisma, Role.ADMIN);
    event = await makeEvent(prisma, {
      dateTime: new Date('2027-03-01T19:30:00.000Z'),
      ticketPrice: new Prisma.Decimal('19.99'),
      seatsAvailable: 100,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** Books through the real route and returns the new booking's id (or undefined on failure). */
  async function book(tickets: number): Promise<string | undefined> {
    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', bearerTokenFor(Role.USER, user.id))
      .send({ tickets });
    expect(response.status).toBe(201);
    return (response.body as BookingBody).booking?.id;
  }

  /** Changes the event's price through the real admin PUT route. */
  async function changePrice(ticketPrice: number): Promise<void> {
    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', bearerTokenFor(Role.ADMIN, admin.id))
      .send({ ticketPrice });
    expect(response.status).toBe(200);
  }

  /** The stored totalPrice of a booking, as a fixed 2-decimal string (exact Decimal). */
  async function storedTotal(id: string | undefined): Promise<string | undefined> {
    const row = await prisma.booking.findUnique({ where: { id: id ?? '' } });
    return row?.totalPrice.toFixed(2);
  }

  it('keeps the stored totalPrice after an admin raises the price', async () => {
    const first = await book(3);

    await changePrice(25);

    expect(await storedTotal(first)).toBe('59.97');
  });

  it('charges a later booking the new price', async () => {
    await book(3);
    await changePrice(25);

    const second = await book(1);

    expect(await storedTotal(second)).toBe('25.00');
  });

  it('returns the new price in the later booking response', async () => {
    await book(3);
    await changePrice(25);

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', bearerTokenFor(Role.USER, user.id))
      .send({ tickets: 1 });

    expect((response.body as BookingBody).booking?.totalPrice).toBe(25);
  });

  it('keeps every booking at its own price through a change to 0.10 and back to 19.99', async () => {
    const atOriginal = await book(3);
    await changePrice(0.1);
    const atTenCents = await book(3);
    await changePrice(19.99);
    const backAtOriginal = await book(2);

    expect(await storedTotal(atOriginal)).toBe('59.97');
    expect(await storedTotal(atTenCents)).toBe('0.30');
    expect(await storedTotal(backAtOriginal)).toBe('39.98');
    expect(await prisma.booking.count()).toBe(3);
  });
});
