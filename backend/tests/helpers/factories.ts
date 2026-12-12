import { Prisma } from '../../src/generated/prisma/client';
import type { Booking, Event, PrismaClient, User } from '../../src/generated/prisma/client';
import { BookingStatus, Category, Role } from '../../src/generated/prisma/enums';
import type { NewEvent } from '../../src/repositories/event.repository';

let sequence = 0;

/**
 * Inserts an event row directly (bypassing the API and its rules, so past events are allowed).
 * Defaults: a unique code, a concert 30 days from now at 49.99 with 100 seats.
 *
 * @param prisma - Client connected to the test database.
 * @param overrides - Fields to set instead of the defaults.
 * @returns The stored event.
 */
export function makeEvent(prisma: PrismaClient, overrides: Partial<NewEvent> = {}): Promise<Event> {
  sequence += 1;
  return prisma.event.create({
    data: {
      eventCode: `EVT-${String(sequence).padStart(4, '0')}`,
      name: `Event ${String(sequence)}`,
      venue: 'City Arena',
      category: Category.CONCERT,
      dateTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 100,
      ...overrides,
    },
  });
}

/**
 * Inserts a user row directly, for tests that need a real user id (e.g. Booking.userId is a
 * foreign key). The password hash is a placeholder: such users cannot log in.
 *
 * @param prisma - Client connected to the test database.
 * @param role - The user's role; USER by default.
 * @returns The stored user.
 */
export function makeUser(prisma: PrismaClient, role: Role = Role.USER): Promise<User> {
  sequence += 1;
  return prisma.user.create({
    data: {
      email: `user${String(sequence)}@example.com`,
      name: `User ${String(sequence)}`,
      passwordHash: 'not-a-real-hash',
      role,
    },
  });
}

/**
 * Inserts a booking row directly (bypassing the booking rules: seats are not changed).
 * Defaults: 1 ticket at 49.99, CONFIRMED, booked on 2026-12-01.
 *
 * @param prisma - Client connected to the test database.
 * @param user - The booking's owner.
 * @param event - The booked event.
 * @param overrides - Fields to set instead of the defaults (e.g. id, bookedAt, status).
 * @returns The stored booking.
 */
export function makeBooking(
  prisma: PrismaClient,
  user: User,
  event: Event,
  overrides: Partial<Omit<Booking, 'userId' | 'eventId'>> = {},
): Promise<Booking> {
  return prisma.booking.create({
    data: {
      userId: user.id,
      eventId: event.id,
      tickets: 1,
      totalPrice: new Prisma.Decimal('49.99'),
      status: BookingStatus.CONFIRMED,
      bookedAt: new Date('2026-12-01T09:00:00.000Z'),
      ...overrides,
    },
  });
}
