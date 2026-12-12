import {
  eventNotFoundError,
  insufficientSeatsError,
  invalidTicketsError,
  MAX_TICKETS,
} from '../errors/domainErrors';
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
   * Checks run in this order: ticket count, event lookup, seats left. The repository's
   * atomic write checks the seats again, so a booking that loses a race for the last seats
   * gets the same INSUFFICIENT_SEATS error. (Past and unknown events: cycle 35.)
   *
   * @param input - Who books, which event, and how many tickets. tickets is checked at run
   *   time too, since it may come from untyped JSON.
   * @returns The stored booking.
   * @throws {BadRequestError} INVALID_TICKETS unless tickets is a whole number from 1 to
   *   MAX_TICKETS; nothing is stored and no seats change.
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   * @throws {BadRequestError} INSUFFICIENT_SEATS if tickets is more than the seats left, when
   *   read or at write time; nothing is stored and no seats change.
   */
  async book(input: BookTicketsInput): Promise<Booking> {
    if (!isValidTicketCount(input.tickets)) {
      throw invalidTicketsError();
    }
    const event = await this.events.findById(input.eventId);
    if (event === null) {
      throw eventNotFoundError();
    }
    if (input.tickets > event.seatsAvailable) {
      throw insufficientSeatsError();
    }
    return this.bookings.book({
      ...input,
      totalPrice: event.ticketPrice.times(input.tickets),
      bookedAt: this.clock.now(),
    });
  }
}

/** True when `tickets` is a whole number from 1 to MAX_TICKETS (rejects NaN, Infinity, non-numbers). */
function isValidTicketCount(tickets: unknown): boolean {
  return (
    typeof tickets === 'number' &&
    Number.isInteger(tickets) &&
    tickets >= 1 &&
    tickets <= MAX_TICKETS
  );
}
