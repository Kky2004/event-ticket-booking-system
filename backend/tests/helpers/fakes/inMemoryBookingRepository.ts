import { randomUUID } from 'node:crypto';
import { eventNotFoundError, insufficientSeatsError } from '../../../src/errors/domainErrors';
import type { Booking } from '../../../src/generated/prisma/client';
import { BookingStatus } from '../../../src/generated/prisma/enums';
import type { BookingRepository, NewBooking } from '../../../src/repositories/booking.repository';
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
}
