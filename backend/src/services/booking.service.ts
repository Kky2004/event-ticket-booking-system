import type { Booking } from '../generated/prisma/client';
import type { Clock } from '../lib/clock';
import type { BookingRepository } from '../repositories/booking.repository';
import type { EventRepository } from '../repositories/event.repository';

/** Input for booking tickets: who books, which event, and how many tickets. */
export interface BookTicketsInput {
  userId: string;
  eventId: string;
  tickets: number;
}

/** Booking use cases. */
export class BookingService {
  /**
   * @param bookings - Where bookings are stored; books atomically with the seat change.
   * @param events - Where the event (and its current ticket price) is read from.
   * @param clock - Source of the booking time.
   */
  constructor(
    // RED stub: protected only until book() reads them (private makes tsc flag them unused).
    protected readonly bookings: BookingRepository,
    protected readonly events: EventRepository,
    protected readonly clock: Clock,
  ) {}

  /**
   * Not implemented yet (RED stub).
   *
   * @param _input - Who books, which event, and how many tickets.
   * @returns Never resolves successfully yet.
   */
  book(_input: BookTicketsInput): Promise<Booking> {
    return Promise.reject(new Error('Not implemented'));
  }
}
