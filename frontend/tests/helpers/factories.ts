import type { Event, MyBooking } from '../../src/api/types';

/**
 * Builds an API event with sensible defaults (upcoming, 100 seats, ₹499.00).
 *
 * @param overrides - Fields to change.
 * @returns The event.
 */
export function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'ROCK-2026',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'CONCERT',
    dateTime: '2026-12-20T14:00:00.000Z',
    ticketPrice: 499,
    seatsAvailable: 100,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

/**
 * Builds a booking as listed by GET /api/bookings/me (CONFIRMED, 2 tickets of the default event).
 *
 * @param overrides - Fields to change.
 * @returns The booking.
 */
export function makeMyBooking(overrides: Partial<MyBooking> = {}): MyBooking {
  const event = makeEvent();
  return {
    id: '22222222-2222-4222-8222-222222222222',
    eventId: event.id,
    tickets: 2,
    totalPrice: 998,
    status: 'CONFIRMED',
    bookedAt: '2026-12-10T10:00:00.000Z',
    cancelledAt: null,
    event: {
      id: event.id,
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: event.dateTime,
    },
    ...overrides,
  };
}
