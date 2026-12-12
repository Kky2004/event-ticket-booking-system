import type { Booking, Prisma } from '../generated/prisma/client';

/** Data needed to store a booking; id, status and cancelledAt come from the repository. */
export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  /** Ticket price at booking time × tickets, exact. */
  totalPrice: Prisma.Decimal;
  bookedAt: Date;
}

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
}
