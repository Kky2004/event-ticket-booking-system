import type { Booking, Event, Prisma } from '../generated/prisma/client';

/** Data needed to store a booking; id, status and cancelledAt come from the repository. */
export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  /** Ticket price at booking time × tickets, exact. */
  totalPrice: Prisma.Decimal;
  bookedAt: Date;
}

/** The event fields shown next to a booking in a user's booking list. */
export type EventSummary = Pick<
  Event,
  'id' | 'eventCode' | 'name' | 'venue' | 'category' | 'dateTime'
>;

/** A stored booking together with a summary of its event. */
export type BookingWithEvent = Booking & { event: EventSummary };

/** Persistence operations the booking service needs. */
export interface BookingRepository {
  /**
   * Atomically takes `tickets` seats from the event and stores a CONFIRMED booking: either
   * both happen or neither does, and seatsAvailable never goes below zero.
   *
   * @param data - The new booking's fields.
   * @returns The stored booking.
   */
  book(data: NewBooking): Promise<Booking>;

  /**
   * @param userId - Whose bookings to list.
   * @returns That user's bookings (any status) with their event summaries, newest first by
   *   bookedAt, ties ordered by id ascending.
   */
  findByUser(userId: string): Promise<BookingWithEvent[]>;
}
