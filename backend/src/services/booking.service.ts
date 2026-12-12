import {
  bookingAlreadyCancelledError,
  bookingNotFoundError,
  eventAlreadyStartedError,
  eventNotFoundError,
  insufficientSeatsError,
  invalidTicketsError,
  MAX_TICKETS,
  notBookingOwnerError,
} from '../errors/domainErrors';
import type { Booking } from '../generated/prisma/client';
import { BookingStatus } from '../generated/prisma/enums';
import type { Clock } from '../lib/clock';
import type { BookingRepository, BookingWithEvent } from '../repositories/booking.repository';
import type { EventRepository } from '../repositories/event.repository';

/** Input for booking tickets: who books, which event, and how many tickets. */
export interface BookTicketsInput {
  userId: string;
  eventId: string;
  /** Untyped on purpose: it may come straight from a JSON body; book() checks it. */
  tickets: unknown;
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
   * Checks run in this order: ticket count, event lookup, started, seats left. "Started"
   * means dateTime at or before now (the opposite of the strict "upcoming" rule). The
   * repository's atomic write checks the event and the seats again, so a booking that loses
   * a race (event deleted, last seats taken) gets the same NOT_FOUND or INSUFFICIENT_SEATS.
   *
   * @param input - Who books, which event, and how many tickets. tickets is checked at run
   *   time too, since it may come from untyped JSON.
   * @returns The stored booking.
   * @throws {BadRequestError} INVALID_TICKETS unless tickets is a whole number from 1 to
   *   MAX_TICKETS; nothing is stored and no seats change.
   * @throws {NotFoundError} NOT_FOUND if no event has that id, when read or at write time.
   * @throws {BadRequestError} EVENT_ALREADY_STARTED if the event's dateTime is not after now.
   * @throws {BadRequestError} INSUFFICIENT_SEATS if tickets is more than the seats left, when
   *   read or at write time; nothing is stored and no seats change.
   */
  async book(input: BookTicketsInput): Promise<Booking> {
    const { userId, eventId, tickets } = input;
    if (!isValidTicketCount(tickets)) {
      throw invalidTicketsError();
    }
    const event = await this.events.findById(eventId);
    if (event === null) {
      throw eventNotFoundError();
    }
    const now = this.clock.now();
    if (event.dateTime.getTime() <= now.getTime()) {
      throw eventAlreadyStartedError();
    }
    if (tickets > event.seatsAvailable) {
      throw insufficientSeatsError();
    }
    return this.bookings.book({
      userId,
      eventId,
      tickets,
      totalPrice: event.ticketPrice.times(tickets),
      bookedAt: now,
    });
  }

  /**
   * Lists a user's own bookings, CONFIRMED and CANCELLED, each with a summary of its event.
   *
   * @param userId - Whose bookings to list (the authenticated caller).
   * @returns The bookings newest first by bookedAt, ties ordered by id ascending; `[]` if none.
   */
  listForUser(userId: string): Promise<BookingWithEvent[]> {
    return this.bookings.findByUser(userId);
  }

  /**
   * Cancels the caller's own booking: it becomes CANCELLED with cancelledAt = the injected
   * Clock's now, and its tickets go back to the event's seatsAvailable, in one atomic
   * repository call. tickets and totalPrice are kept. Checks run in this order: the booking
   * exists (404), the caller made it (403; admins too, and also for an already cancelled
   * booking, so non-owners learn nothing about its state), not already cancelled (409), the
   * event has not started (400; "started" means dateTime at or before now, as for booking).
   * The repository's atomic cancel checks the status again, so losing a race to a concurrent
   * cancel gets the same 409 and the seats are returned only once.
   *
   * @param userId - The caller; only the user who made the booking may cancel it.
   * @param bookingId - Id of the booking to cancel.
   * @returns The updated booking.
   * @throws {NotFoundError} NOT_FOUND "Booking not found" if no booking has that id, when
   *   read or at write time.
   * @throws {ForbiddenError} NOT_BOOKING_OWNER if the caller did not make the booking.
   * @throws {ConflictError} BOOKING_ALREADY_CANCELLED if the booking is already cancelled,
   *   when read or at write time.
   * @throws {BadRequestError} EVENT_ALREADY_STARTED if the booking's event has started.
   */
  async cancel(userId: string, bookingId: string): Promise<Booking> {
    const booking = await this.bookings.findById(bookingId);
    if (booking === null) {
      throw bookingNotFoundError();
    }
    if (booking.userId !== userId) {
      throw notBookingOwnerError();
    }
    if (booking.status === BookingStatus.CANCELLED) {
      throw bookingAlreadyCancelledError();
    }
    const event = await this.events.findById(booking.eventId);
    if (event === null) {
      // Unreachable while Booking.event is a Restrict foreign key; required by the types.
      throw eventNotFoundError();
    }
    const now = this.clock.now();
    if (event.dateTime.getTime() <= now.getTime()) {
      throw eventAlreadyStartedError();
    }
    return this.bookings.cancel(bookingId, now);
  }
}

/** True when `tickets` is a whole number from 1 to MAX_TICKETS (rejects NaN, Infinity, non-numbers). */
function isValidTicketCount(tickets: unknown): tickets is number {
  return (
    typeof tickets === 'number' &&
    Number.isInteger(tickets) &&
    tickets >= 1 &&
    tickets <= MAX_TICKETS
  );
}
