import { randomUUID } from 'node:crypto';
import { AppError } from '../../src/errors/AppError';
import { Prisma } from '../../src/generated/prisma/client';
import type { Booking, Event, PrismaClient, User } from '../../src/generated/prisma/client';
import { BookingStatus } from '../../src/generated/prisma/enums';
import type { NewBooking } from '../../src/repositories/booking.repository';
import { PrismaBookingRepository } from '../../src/repositories/prismaBooking.repository';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeBooking, makeEvent, makeUser } from '../helpers/factories';

const BOOKED_AT = new Date('2026-12-12T10:00:00.000Z');

describe('PrismaBookingRepository.book (test database)', () => {
  let prisma: PrismaClient;
  let repository: PrismaBookingRepository;
  let user: User;
  let event: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new PrismaBookingRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    user = await makeUser(prisma);
    event = await makeEvent(prisma, {
      ticketPrice: new Prisma.Decimal('19.99'),
      seatsAvailable: 10,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function newBooking(overrides: Partial<NewBooking> = {}): NewBooking {
    return {
      userId: user.id,
      eventId: event.id,
      tickets: 3,
      totalPrice: new Prisma.Decimal('59.97'),
      bookedAt: BOOKED_AT,
      ...overrides,
    };
  }

  /** Runs a book expected to fail and returns the rejection reason (or a marker string). */
  async function failedBook(data: NewBooking): Promise<unknown> {
    return repository.book(data).then(
      () => 'book unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  /** No booking row exists and the event row is exactly as created. */
  async function expectNothingWritten() {
    expect(await prisma.booking.count()).toBe(0);
    expect(await prisma.event.findUnique({ where: { id: event.id } })).toEqual(event);
  }

  it('stores a CONFIRMED booking with the given fields and returns the stored row', async () => {
    const booking = await repository.book(newBooking()).catch(() => undefined);

    const rows = await prisma.booking.findMany();
    expect(rows).toHaveLength(1);
    expect(booking).toEqual(rows[0]);
    expect(rows[0]).toMatchObject({
      userId: user.id,
      eventId: event.id,
      tickets: 3,
      status: 'CONFIRMED',
      bookedAt: BOOKED_AT,
      cancelledAt: null,
    });
    expect(rows[0]?.totalPrice.equals(new Prisma.Decimal('59.97'))).toBe(true);
  });

  it('takes the tickets from the event in the same write', async () => {
    await repository.book(newBooking({ tickets: 3 })).catch(() => undefined);

    expect((await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable).toBe(7);
  });

  it('can take every remaining seat', async () => {
    await repository
      .book(newBooking({ tickets: 10, totalPrice: new Prisma.Decimal('199.90') }))
      .catch(() => undefined);

    expect((await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable).toBe(0);
    expect(await prisma.booking.count()).toBe(1);
  });

  it('rejects with 400 INSUFFICIENT_SEATS and writes nothing when too few seats are left', async () => {
    const error = await failedBook(newBooking({ tickets: 11 }));

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 400, code: 'INSUFFICIENT_SEATS' });
    await expectNothingWritten();
  });

  it('rejects with 404 NOT_FOUND and writes nothing for an unknown event', async () => {
    const error = await failedBook(newBooking({ eventId: randomUUID() }));

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', message: 'Event not found' });
    await expectNothingWritten();
  });

  it('rejects with 401 UNAUTHORIZED and rolls back the seat change for an unknown user', async () => {
    const error = await failedBook(newBooking({ userId: randomUUID() }));

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Missing or invalid access token',
    });
    await expectNothingWritten();
  });
});

describe('PrismaBookingRepository findById and cancel (test database)', () => {
  const CANCELLED_AT = new Date('2026-12-12T10:30:00.000Z');
  let prisma: PrismaClient;
  let repository: PrismaBookingRepository;
  let event: Event;
  let booking: Booking;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new PrismaBookingRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    const user = await makeUser(prisma);
    event = await makeEvent(prisma, { seatsAvailable: 7 });
    booking = await makeBooking(prisma, user, event, { tickets: 3 });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function failedCancel(id: string): Promise<unknown> {
    return repository.cancel(id, CANCELLED_AT).then(
      () => 'cancel unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  async function seatsLeft(): Promise<number | undefined> {
    return (await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable;
  }

  it('findById returns the stored booking', async () => {
    expect(await repository.findById(booking.id).catch(() => undefined)).toEqual(booking);
  });

  it('findById returns null for an unknown id', async () => {
    expect(await repository.findById(randomUUID()).catch(() => undefined)).toBeNull();
  });

  it('cancel marks the booking CANCELLED with cancelledAt and returns the stored row', async () => {
    const cancelled = await repository.cancel(booking.id, CANCELLED_AT).catch(() => undefined);

    const stored = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(stored).toMatchObject({ status: 'CANCELLED', cancelledAt: CANCELLED_AT, tickets: 3 });
    expect(cancelled).toEqual(stored);
  });

  it("cancel gives the booking's tickets back to the event in the same write", async () => {
    await repository.cancel(booking.id, CANCELLED_AT).catch(() => undefined);

    expect(await seatsLeft()).toBe(10);
  });

  it('cancel rejects with 404 NOT_FOUND "Booking not found" for an unknown id', async () => {
    const error = await failedCancel(randomUUID());

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Booking not found',
    });
    expect(await seatsLeft()).toBe(7);
  });

  it('cancel rejects with 409 BOOKING_ALREADY_CANCELLED and changes nothing when already cancelled', async () => {
    const earlier = new Date('2026-12-12T10:10:00.000Z');
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.CANCELLED, cancelledAt: earlier },
    });

    const error = await failedCancel(booking.id);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 409, code: 'BOOKING_ALREADY_CANCELLED' });
    expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toMatchObject({
      status: 'CANCELLED',
      cancelledAt: earlier,
    });
    expect(await seatsLeft()).toBe(7);
  });
});
