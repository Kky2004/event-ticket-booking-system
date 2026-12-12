import { Prisma } from '../../src/generated/prisma/client';
import { Category } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import type { NewEvent } from '../../src/repositories/event.repository';
import { BookingService } from '../../src/services/booking.service';
import { InMemoryBookingRepository } from '../helpers/fakes/inMemoryBookingRepository';
import { InMemoryEventRepository } from '../helpers/fakes/inMemoryEventRepository';

const NOW = new Date('2026-12-12T10:00:00.000Z');
const USER_ID = 'user-1';

function eventData(overrides: Partial<NewEvent> = {}): NewEvent {
  return {
    eventCode: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'City Arena',
    category: Category.CONCERT,
    dateTime: new Date('2027-03-01T19:30:00.000Z'),
    ticketPrice: new Prisma.Decimal('19.99'),
    seatsAvailable: 10,
    ...overrides,
  };
}

function setup() {
  const events = new InMemoryEventRepository();
  const bookings = new InMemoryBookingRepository(events);
  const clock: Clock = { now: () => NOW };
  const service = new BookingService(bookings, events, clock);
  return { events, bookings, service };
}

describe('BookingService.book', () => {
  it('returns a CONFIRMED booking for the user, event and tickets, booked at the clock time', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData());

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 3 })
      .catch(() => undefined);

    expect(booking).toMatchObject({
      userId: USER_ID,
      eventId: event.id,
      tickets: 3,
      status: 'CONFIRMED',
      bookedAt: NOW,
      cancelledAt: null,
    });
    expect(booking?.id).toEqual(expect.any(String));
  });

  it('stores the booking and returns the stored one', async () => {
    const { events, bookings, service } = setup();
    const event = await events.create(eventData());

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 3 })
      .catch(() => undefined);

    expect(bookings.bookings).toHaveLength(1);
    expect(booking).toBe(bookings.bookings[0]);
  });

  it('computes totalPrice exactly as a Prisma.Decimal: 19.99 x 3 = 59.97', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ ticketPrice: new Prisma.Decimal('19.99') }));

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 3 })
      .catch(() => undefined);

    expect(booking?.totalPrice).toBeInstanceOf(Prisma.Decimal);
    expect(booking?.totalPrice.toFixed(2)).toBe('59.97');
    expect(booking?.totalPrice.equals(new Prisma.Decimal('59.97'))).toBe(true);
  });

  it('has no floating-point error in totalPrice: 0.10 x 3 = 0.30 exactly', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ ticketPrice: new Prisma.Decimal('0.10') }));

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 3 })
      .catch(() => undefined);

    expect(booking?.totalPrice.equals(new Prisma.Decimal('0.3'))).toBe(true);
  });

  it('takes the booked tickets from that event only', async () => {
    const { events, service } = setup();
    const booked = await events.create(eventData({ eventCode: 'BOOKED', seatsAvailable: 10 }));
    const other = await events.create(eventData({ eventCode: 'OTHER', seatsAvailable: 10 }));

    await service.book({ userId: USER_ID, eventId: booked.id, tickets: 3 }).catch(() => undefined);

    expect((await events.findById(booked.id))?.seatsAvailable).toBe(7);
    expect((await events.findById(other.id))?.seatsAvailable).toBe(10);
  });

  it('can book every remaining seat', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ seatsAvailable: 4 }));

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 4 })
      .catch(() => undefined);

    expect(booking?.tickets).toBe(4);
    expect((await events.findById(event.id))?.seatsAvailable).toBe(0);
  });
});
