import { randomUUID } from 'node:crypto';
import {
  bookingAlreadyCancelledError,
  bookingNotFoundError,
  eventNotFoundError,
  insufficientSeatsError,
} from '../../../src/errors/domainErrors';
import type { Booking } from '../../../src/generated/prisma/client';
import { BookingStatus } from '../../../src/generated/prisma/enums';
import type {
  BookingRepository,
  BookingWithEvent,
  NewBooking,
} from '../../../src/repositories/booking.repository';
import type { InMemoryEventRepository } from './inMemoryEventRepository';

/**
 * Test double for BookingRepository that keeps bookings in an array and takes seats from the
 * events of an InMemoryEventRepository (unit tests only). `book` checks and changes everything
 * synchronously, so it is atomic: on any rejection nothing has changed.
 */
export class InMemoryBookingRepository implements BookingRepository {
  readonly bookings: Booking[] = [];

  /** @param events - The fake event store whose seat counts bookings change. */
  constructor(private readonly events: InMemoryEventRepository) {}

  /**
   * Same contract as the Prisma version: seats and booking change together or not at all.
   * At write time, an unknown (e.g. just deleted) event rejects with eventNotFoundError() and
   * too few seats with insufficientSeatsError().
   */
  book(data: NewBooking): Promise<Booking> {
    const index = this.events.events.findIndex((event) => event.id === data.eventId);
    const event = this.events.events[index];
    if (event === undefined) {
      return Promise.reject(eventNotFoundError());
    }
    if (event.seatsAvailable < data.tickets) {
      return Promise.reject(insufficientSeatsError());
    }
    this.events.events[index] = { ...event, seatsAvailable: event.seatsAvailable - data.tickets };
    const booking: Booking = {
      id: randomUUID(),
      status: BookingStatus.CONFIRMED,
      cancelledAt: null,
      ...data,
    };
    this.bookings.push(booking);
    return Promise.resolve(booking);
  }

  /**
   * Same contract as the Prisma version: that user's bookings with event summaries, newest
   * first by bookedAt, ties by id ascending. Rejects if a booking's event is missing (the
   * database's Restrict foreign key prevents that for real).
   */
  findByUser(userId: string): Promise<BookingWithEvent[]> {
    const mine: BookingWithEvent[] = [];
    for (const booking of this.bookings.filter((candidate) => candidate.userId === userId)) {
      const event = this.events.events.find((candidate) => candidate.id === booking.eventId);
      if (event === undefined) {
        return Promise.reject(new Error(`fake: no event with id ${booking.eventId}`));
      }
      const { id, eventCode, name, venue, category, dateTime } = event;
      mine.push({ ...booking, event: { id, eventCode, name, venue, category, dateTime } });
    }
    mine.sort(
      (a, b) =>
        b.bookedAt.getTime() - a.bookedAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    return Promise.resolve(mine);
  }

  findById(id: string): Promise<Booking | null> {
    return Promise.resolve(this.bookings.find((booking) => booking.id === id) ?? null);
  }

  /**
   * Same contract as the Prisma version: status, cancelledAt and the seat return change
   * together. Checks and changes everything synchronously (atomic); rejects with nothing
   * changed: bookingNotFoundError() for an unknown (e.g. just deleted) booking,
   * bookingAlreadyCancelledError() for a booking that is already CANCELLED (e.g. cancelled by
   * a concurrent request), a plain Error for a missing event.
   */
  cancel(bookingId: string, cancelledAt: Date): Promise<Booking> {
    const bookingIndex = this.bookings.findIndex((booking) => booking.id === bookingId);
    const booking = this.bookings[bookingIndex];
    if (booking === undefined) {
      return Promise.reject(bookingNotFoundError());
    }
    if (booking.status === BookingStatus.CANCELLED) {
      return Promise.reject(bookingAlreadyCancelledError());
    }
    const eventIndex = this.events.events.findIndex((event) => event.id === booking.eventId);
    const event = this.events.events[eventIndex];
    if (event === undefined) {
      return Promise.reject(new Error(`fake: no event with id ${booking.eventId}`));
    }
    this.events.events[eventIndex] = {
      ...event,
      seatsAvailable: event.seatsAvailable + booking.tickets,
    };
    const cancelled: Booking = { ...booking, status: BookingStatus.CANCELLED, cancelledAt };
    this.bookings[bookingIndex] = cancelled;
    return Promise.resolve(cancelled);
  }
}
