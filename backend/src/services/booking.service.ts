import { eventNotFoundError } from '../errors/domainErrors';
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
    private readonly bookings: BookingRepository,
    private readonly events: EventRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Books tickets for an event: stores a CONFIRMED booking and takes the seats from the event
   * in one atomic repository call. totalPrice is the event's current ticket price × tickets,
   * computed exactly with Prisma.Decimal; bookedAt is the injected Clock's now.
   * (Ticket-count rules come in cycle 33; past and unknown events in cycle 35.)
   *
   * @param input - Who books, which event, and how many tickets.
   * @returns The stored booking.
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   */
  async book(input: BookTicketsInput): Promise<Booking> {
    const event = await this.events.findById(input.eventId);
    if (event === null) {
      throw eventNotFoundError();
    }
    return this.bookings.book({
      ...input,
      totalPrice: event.ticketPrice.times(input.tickets),
      bookedAt: this.clock.now(),
    });
  }
}
