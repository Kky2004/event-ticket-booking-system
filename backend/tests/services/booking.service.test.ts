import { AppError } from '../../src/errors/AppError';
import { Prisma, type Booking } from '../../src/generated/prisma/client';
import { BookingStatus, Category } from '../../src/generated/prisma/enums';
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

/**
 * Runs a book expected to fail and returns the rejection reason. If it succeeds instead,
 * returns a marker string, so the caller's assertions (not this helper) report the failure.
 */
async function failedBook(
  service: BookingService,
  input: Parameters<BookingService['book']>[0],
): Promise<unknown> {
  return service.book(input).then(
    () => 'book unexpectedly succeeded',
    (error: unknown) => error,
  );
}

/**
 * Passes a value the type system would refuse as `tickets`. The service is the last line of
 * defence for values that reach it from untyped input (JSON bodies), so it must reject them.
 */
function asTickets(value: unknown): number {
  return value as number;
}

const MAX_TICKETS = 2147483647;

const INVALID_TICKETS: readonly (readonly [string, unknown])[] = [
  ['0', 0],
  ['-1', -1],
  ['2.5', 2.5],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['the string "2"', '2'],
  ['null', null],
  ['undefined', undefined],
  ['2147483648 (above the 32-bit Int maximum)', MAX_TICKETS + 1],
];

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

describe('BookingService.book ticket count', () => {
  describe.each(INVALID_TICKETS)('with tickets = %s', (_label, tickets) => {
    it('rejects with a 400 INVALID_TICKETS error on tickets', async () => {
      const { events, service } = setup();
      const event = await events.create(eventData());

      const error = await failedBook(service, {
        userId: USER_ID,
        eventId: event.id,
        tickets: asTickets(tickets),
      });

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'INVALID_TICKETS',
        message: 'Tickets must be a whole number from 1 to 2147483647',
        details: [
          { path: 'tickets', message: 'Tickets must be a whole number from 1 to 2147483647' },
        ],
      });
    });

    it('never calls repository book', async () => {
      const { events, bookings, service } = setup();
      const event = await events.create(eventData());
      const book = jest.spyOn(bookings, 'book');

      await failedBook(service, {
        userId: USER_ID,
        eventId: event.id,
        tickets: asTickets(tickets),
      });

      expect(book).not.toHaveBeenCalled();
    });

    it('leaves seats and bookings unchanged', async () => {
      const { events, bookings, service } = setup();
      const event = await events.create(eventData({ seatsAvailable: 10 }));

      await failedBook(service, {
        userId: USER_ID,
        eventId: event.id,
        tickets: asTickets(tickets),
      });

      expect((await events.findById(event.id))?.seatsAvailable).toBe(10);
      expect(bookings.bookings).toHaveLength(0);
    });
  });

  it('checks tickets before the event lookup: invalid tickets for an unknown event -> 400', async () => {
    const { events, service } = setup();
    const findById = jest.spyOn(events, 'findById');

    const error = await failedBook(service, {
      userId: USER_ID,
      eventId: 'no-such-event',
      tickets: 0,
    });

    expect(error).toMatchObject({ statusCode: 400, code: 'INVALID_TICKETS' });
    expect(findById).not.toHaveBeenCalled();
  });

  it('accepts the smallest valid count, 1', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ seatsAvailable: 10 }));

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 1 })
      .catch(() => undefined);

    expect(booking?.tickets).toBe(1);
    expect((await events.findById(event.id))?.seatsAvailable).toBe(9);
  });

  it('accepts the largest valid count, 2147483647, with an exact totalPrice', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ seatsAvailable: MAX_TICKETS }));

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: MAX_TICKETS })
      .catch(() => undefined);

    expect(booking?.tickets).toBe(MAX_TICKETS);
    expect(booking?.totalPrice.equals(new Prisma.Decimal('42928198103.53'))).toBe(true);
    expect((await events.findById(event.id))?.seatsAvailable).toBe(0);
  });
});

describe('BookingService.book seats available', () => {
  const NOT_ENOUGH_SEATS: readonly (readonly [string, number, number])[] = [
    ['3 tickets with 2 seats left', 2, 3],
    ['1 ticket on a sold-out event', 0, 1],
    ['2147483647 tickets on a sold-out event', 0, MAX_TICKETS],
  ];

  describe.each(NOT_ENOUGH_SEATS)('%s', (_label, seatsAvailable, tickets) => {
    it('rejects with a 400 INSUFFICIENT_SEATS error on tickets', async () => {
      const { events, service } = setup();
      const event = await events.create(eventData({ seatsAvailable }));

      const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets });

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'INSUFFICIENT_SEATS',
        message: 'Not enough seats available for this booking',
        details: [{ path: 'tickets', message: 'Not enough seats available for this booking' }],
      });
    });

    it('never says how many seats are left', async () => {
      const { events, service } = setup();
      const event = await events.create(eventData({ seatsAvailable }));

      const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets });

      expect(error).toBeInstanceOf(AppError);
      const { message, details } = error as AppError;
      expect(JSON.stringify({ message, details })).not.toMatch(/\d/);
    });

    it('never calls repository book', async () => {
      const { events, bookings, service } = setup();
      const event = await events.create(eventData({ seatsAvailable }));
      const book = jest.spyOn(bookings, 'book');

      await failedBook(service, { userId: USER_ID, eventId: event.id, tickets });

      expect(book).not.toHaveBeenCalled();
    });

    it('stores no booking and leaves seats unchanged', async () => {
      const { events, bookings, service } = setup();
      const event = await events.create(eventData({ seatsAvailable }));

      await failedBook(service, { userId: USER_ID, eventId: event.id, tickets });

      expect(bookings.bookings).toHaveLength(0);
      expect((await events.findById(event.id))?.seatsAvailable).toBe(seatsAvailable);
    });
  });

  it('accepts booking exactly the seats left', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ seatsAvailable: 3 }));

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 3 })
      .catch(() => undefined);

    expect(booking?.tickets).toBe(3);
    expect((await events.findById(event.id))?.seatsAvailable).toBe(0);
  });

  it('checks the ticket format first: invalid tickets on a sold-out event -> INVALID_TICKETS', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ seatsAvailable: 0 }));

    const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 0 });

    expect(error).toMatchObject({ statusCode: 400, code: 'INVALID_TICKETS' });
  });

  describe('when another booking takes the seats between the read and the write', () => {
    /**
     * Event with 10 seats. Right after the service reads it (10 seats: enough for 3), another
     * user books 9 through the same atomic repository, so only 1 seat is left at write time.
     */
    async function setupLostRace() {
      const context = setup();
      const { events, bookings } = context;
      const event = await events.create(eventData({ seatsAvailable: 10 }));
      const readEvent = events.findById.bind(events);
      jest.spyOn(events, 'findById').mockImplementationOnce(async (id) => {
        const snapshot = await readEvent(id);
        await bookings.book({
          userId: 'other-user',
          eventId: event.id,
          tickets: 9,
          totalPrice: new Prisma.Decimal('179.91'),
          bookedAt: NOW,
        });
        return snapshot;
      });
      return { ...context, event };
    }

    it('rejects with the same 400 INSUFFICIENT_SEATS error from the repository', async () => {
      const { event, service } = await setupLostRace();

      const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 3 });

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'INSUFFICIENT_SEATS',
        message: 'Not enough seats available for this booking',
      });
    });

    it('stores only the other booking and leaves its 1 seat', async () => {
      const { events, bookings, event, service } = await setupLostRace();

      await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 3 });

      expect(bookings.bookings).toHaveLength(1);
      expect(bookings.bookings[0]?.userId).toBe('other-user');
      expect((await events.findById(event.id))?.seatsAvailable).toBe(1);
    });
  });
});

describe('BookingService.book unknown event', () => {
  it('rejects with a 404 NOT_FOUND error', async () => {
    const { service } = setup();

    const error = await failedBook(service, {
      userId: USER_ID,
      eventId: 'no-such-event',
      tickets: 1,
    });

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', message: 'Event not found' });
  });

  it('never calls repository book and stores no booking', async () => {
    const { bookings, service } = setup();
    const book = jest.spyOn(bookings, 'book');

    await failedBook(service, { userId: USER_ID, eventId: 'no-such-event', tickets: 1 });

    expect(book).not.toHaveBeenCalled();
    expect(bookings.bookings).toHaveLength(0);
  });

  describe('when the event is deleted between the read and the write', () => {
    /** Right after the service reads the event, it is deleted, so the write finds no event. */
    async function setupDeletedRace() {
      const context = setup();
      const { events } = context;
      const event = await events.create(eventData({ seatsAvailable: 10 }));
      const readEvent = events.findById.bind(events);
      jest.spyOn(events, 'findById').mockImplementationOnce(async (id) => {
        const snapshot = await readEvent(id);
        await events.delete(event.id);
        return snapshot;
      });
      return { ...context, event };
    }

    it('rejects with the same 404 NOT_FOUND error from the repository', async () => {
      const { event, service } = await setupDeletedRace();

      const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 3 });

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Event not found',
      });
    });

    it('stores no booking', async () => {
      const { bookings, event, service } = await setupDeletedRace();

      await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 3 });

      expect(bookings.bookings).toHaveLength(0);
    });
  });
});

describe('BookingService.book started events', () => {
  const STARTED: readonly (readonly [string, Date])[] = [
    ['exactly at start (dateTime == now)', NOW],
    ['one second after start', new Date(NOW.getTime() - 1000)],
    ['long past', new Date('2026-01-01T00:00:00.000Z')],
  ];

  describe.each(STARTED)('%s', (_label, dateTime) => {
    it('rejects with a 400 EVENT_ALREADY_STARTED error', async () => {
      const { events, service } = setup();
      const event = await events.create(eventData({ dateTime }));

      const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 1 });

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'EVENT_ALREADY_STARTED',
        message: 'This event has already started',
      });
    });

    it('never calls repository book', async () => {
      const { events, bookings, service } = setup();
      const event = await events.create(eventData({ dateTime }));
      const book = jest.spyOn(bookings, 'book');

      await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 1 });

      expect(book).not.toHaveBeenCalled();
    });

    it('stores no booking and leaves seats unchanged', async () => {
      const { events, bookings, service } = setup();
      const event = await events.create(eventData({ dateTime, seatsAvailable: 10 }));

      await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 1 });

      expect(bookings.bookings).toHaveLength(0);
      expect((await events.findById(event.id))?.seatsAvailable).toBe(10);
    });
  });

  it('accepts an event that starts one second from now', async () => {
    const { events, service } = setup();
    const event = await events.create(
      eventData({ dateTime: new Date(NOW.getTime() + 1000), seatsAvailable: 10 }),
    );

    const booking = await service
      .book({ userId: USER_ID, eventId: event.id, tickets: 1 })
      .catch(() => undefined);

    expect(booking?.tickets).toBe(1);
    expect((await events.findById(event.id))?.seatsAvailable).toBe(9);
  });

  it('checks started before seats: a started sold-out event -> EVENT_ALREADY_STARTED', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ dateTime: NOW, seatsAvailable: 0 }));

    const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 1 });

    expect(error).toMatchObject({ statusCode: 400, code: 'EVENT_ALREADY_STARTED' });
  });

  it('checks the ticket format first: invalid tickets on a started event -> INVALID_TICKETS', async () => {
    const { events, service } = setup();
    const event = await events.create(eventData({ dateTime: NOW }));

    const error = await failedBook(service, { userId: USER_ID, eventId: event.id, tickets: 0 });

    expect(error).toMatchObject({ statusCode: 400, code: 'INVALID_TICKETS' });
  });
});

describe('BookingService.listForUser', () => {
  /** Puts a booking straight into the fake, with a chosen id, owner, time and status. */
  function seed(
    bookings: InMemoryBookingRepository,
    eventId: string,
    overrides: Partial<Booking> & Pick<Booking, 'id' | 'userId' | 'bookedAt'>,
  ): void {
    bookings.bookings.push({
      eventId,
      tickets: 1,
      totalPrice: new Prisma.Decimal('19.99'),
      status: BookingStatus.CONFIRMED,
      cancelledAt: null,
      ...overrides,
    });
  }

  it("returns only that user's bookings, each with its event summary", async () => {
    const { events, bookings, service } = setup();
    const event = await events.create(eventData());
    seed(bookings, event.id, { id: 'mine', userId: USER_ID, bookedAt: NOW });
    seed(bookings, event.id, { id: 'theirs', userId: 'user-2', bookedAt: NOW });

    const list = await service.listForUser(USER_ID).catch(() => undefined);

    expect(list?.map((booking) => booking.id)).toEqual(['mine']);
    expect(list?.[0]?.event).toEqual({
      id: event.id,
      eventCode: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      dateTime: new Date('2027-03-01T19:30:00.000Z'),
    });
  });

  it('orders newest first by bookedAt', async () => {
    const { events, bookings, service } = setup();
    const event = await events.create(eventData());
    seed(bookings, event.id, {
      id: 'b',
      userId: USER_ID,
      bookedAt: new Date('2026-12-01T00:00:00Z'),
    });
    seed(bookings, event.id, {
      id: 'c',
      userId: USER_ID,
      bookedAt: new Date('2026-12-03T00:00:00Z'),
    });
    seed(bookings, event.id, {
      id: 'a',
      userId: USER_ID,
      bookedAt: new Date('2026-12-02T00:00:00Z'),
    });

    const list = await service.listForUser(USER_ID).catch(() => undefined);

    expect(list?.map((booking) => booking.id)).toEqual(['c', 'a', 'b']);
  });

  it('orders bookings with the same bookedAt by id ascending', async () => {
    const { events, bookings, service } = setup();
    const event = await events.create(eventData());
    seed(bookings, event.id, { id: 'id-2', userId: USER_ID, bookedAt: NOW });
    seed(bookings, event.id, { id: 'id-3', userId: USER_ID, bookedAt: NOW });
    seed(bookings, event.id, { id: 'id-1', userId: USER_ID, bookedAt: NOW });

    const list = await service.listForUser(USER_ID).catch(() => undefined);

    expect(list?.map((booking) => booking.id)).toEqual(['id-1', 'id-2', 'id-3']);
  });

  it('includes cancelled bookings', async () => {
    const { events, bookings, service } = setup();
    const event = await events.create(eventData());
    seed(bookings, event.id, {
      id: 'cancelled',
      userId: USER_ID,
      bookedAt: NOW,
      status: BookingStatus.CANCELLED,
      cancelledAt: NOW,
    });

    const list = await service.listForUser(USER_ID).catch(() => undefined);

    expect(list).toHaveLength(1);
    expect(list?.[0]).toMatchObject({ status: 'CANCELLED', cancelledAt: NOW });
  });

  it('returns an empty list for a user with no bookings', async () => {
    const { service } = setup();

    const list = await service.listForUser(USER_ID).catch(() => undefined);

    expect(list).toEqual([]);
  });
});

describe('BookingService.cancel', () => {
  const CANCEL_TIME = new Date('2026-12-20T08:30:00.000Z');

  /**
   * Like setup(), but the Clock can be moved: bookings are made at NOW, then the clock is
   * moved to CANCEL_TIME before cancelling, so bookedAt and cancelledAt differ.
   */
  async function setupWithBookings() {
    const events = new InMemoryEventRepository();
    const bookings = new InMemoryBookingRepository(events);
    let now = NOW;
    const clock: Clock = { now: () => now };
    const service = new BookingService(bookings, events, clock);
    const rock = await events.create(eventData({ eventCode: 'ROCK', seatsAvailable: 10 }));
    const jazz = await events.create(eventData({ eventCode: 'JAZZ', seatsAvailable: 20 }));
    const target = await service.book({ userId: USER_ID, eventId: rock.id, tickets: 3 });
    const sameEvent = await service.book({ userId: 'user-2', eventId: rock.id, tickets: 2 });
    const otherEvent = await service.book({ userId: USER_ID, eventId: jazz.id, tickets: 4 });
    now = CANCEL_TIME;
    return { events, bookings, service, rock, jazz, target, sameEvent, otherEvent };
  }

  it('returns the booking as CANCELLED with cancelledAt from the clock', async () => {
    const { service, target } = await setupWithBookings();

    const cancelled = await service.cancel(USER_ID, target.id).catch(() => undefined);

    expect(cancelled).toMatchObject({
      id: target.id,
      status: 'CANCELLED',
      cancelledAt: CANCEL_TIME,
    });
  });

  it('stores the cancelled booking and returns the stored one', async () => {
    const { bookings, service, target } = await setupWithBookings();

    const cancelled = await service.cancel(USER_ID, target.id).catch(() => undefined);

    const stored = await bookings.findById(target.id);
    expect(stored).toMatchObject({ status: 'CANCELLED', cancelledAt: CANCEL_TIME });
    expect(cancelled).toEqual(stored);
  });

  it("gives the booking's tickets back to the event: 5 -> 8 after cancelling 3", async () => {
    const { events, service, rock, target } = await setupWithBookings();
    expect((await events.findById(rock.id))?.seatsAvailable).toBe(5);

    await service.cancel(USER_ID, target.id).catch(() => undefined);

    expect((await events.findById(rock.id))?.seatsAvailable).toBe(8);
  });

  it('keeps tickets, totalPrice, owner, event and bookedAt unchanged', async () => {
    const { service, target } = await setupWithBookings();

    const cancelled = await service.cancel(USER_ID, target.id).catch(() => undefined);

    expect(cancelled).toMatchObject({
      userId: USER_ID,
      eventId: target.eventId,
      tickets: 3,
      bookedAt: NOW,
    });
    expect(cancelled?.totalPrice.equals(new Prisma.Decimal('59.97'))).toBe(true);
  });

  it('leaves other bookings and other events untouched', async () => {
    const { events, bookings, service, jazz, target, sameEvent, otherEvent } =
      await setupWithBookings();

    await service.cancel(USER_ID, target.id).catch(() => undefined);

    expect(await bookings.findById(sameEvent.id)).toEqual(sameEvent);
    expect(await bookings.findById(otherEvent.id)).toEqual(otherEvent);
    expect((await events.findById(jazz.id))?.seatsAvailable).toBe(16);
  });
});

describe('BookingService.cancel owner check and unknown booking', () => {
  const OWNER_ID = USER_ID;
  const CANCEL_TIME = new Date('2026-12-20T08:30:00.000Z');

  /** Rock (10 seats) with the owner's booking of 3 (7 seats left); clock at NOW. */
  async function setupWithBooking() {
    const context = setup();
    const { events, service } = context;
    const rock = await events.create(eventData({ seatsAvailable: 10 }));
    const booking = await service.book({ userId: OWNER_ID, eventId: rock.id, tickets: 3 });
    return { ...context, rock, booking };
  }

  /** Runs a cancel expected to fail and returns the rejection reason (or a marker string). */
  async function failedCancel(
    service: BookingService,
    userId: string,
    bookingId: string,
  ): Promise<unknown> {
    return service.cancel(userId, bookingId).then(
      () => 'cancel unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  async function seatsOf(events: InMemoryEventRepository, eventId: string) {
    return (await events.findById(eventId))?.seatsAvailable;
  }

  describe('unknown booking id', () => {
    it('rejects with a 404 NOT_FOUND "Booking not found" error', async () => {
      const { service } = await setupWithBooking();

      const error = await failedCancel(service, OWNER_ID, 'no-such-booking');

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Booking not found',
      });
    });

    it('never calls repository cancel', async () => {
      const { bookings, service } = await setupWithBooking();
      const cancel = jest.spyOn(bookings, 'cancel');

      await failedCancel(service, OWNER_ID, 'no-such-booking');

      expect(cancel).not.toHaveBeenCalled();
    });

    it('leaves every booking and the seats unchanged', async () => {
      const { events, bookings, service, rock, booking } = await setupWithBooking();

      await failedCancel(service, OWNER_ID, 'no-such-booking');

      expect(bookings.bookings).toEqual([booking]);
      expect(await seatsOf(events, rock.id)).toBe(7);
    });
  });

  describe.each([
    ['another user', 'user-2'],
    ['an admin who did not make the booking', 'admin-1'],
  ])('cancelled by %s', (_label, callerId) => {
    it('rejects with a 403 NOT_BOOKING_OWNER error', async () => {
      const { booking, service } = await setupWithBooking();

      const error = await failedCancel(service, callerId, booking.id);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 403,
        code: 'NOT_BOOKING_OWNER',
        message: 'You can only cancel your own bookings',
      });
    });

    it("never reveals the owner's id or any booking details", async () => {
      const { booking, service } = await setupWithBooking();

      const error = await failedCancel(service, callerId, booking.id);

      expect(error).toBeInstanceOf(AppError);
      const { message, details } = error as AppError;
      expect(details).toBeUndefined();
      for (const secret of [OWNER_ID, booking.id, booking.eventId, '59.97', 'CONFIRMED']) {
        expect(message).not.toContain(secret);
      }
    });

    it('never calls repository cancel', async () => {
      const { bookings, booking, service } = await setupWithBooking();
      const cancel = jest.spyOn(bookings, 'cancel');

      await failedCancel(service, callerId, booking.id);

      expect(cancel).not.toHaveBeenCalled();
    });

    it('leaves the booking (status, cancelledAt) and the seats unchanged', async () => {
      const { events, bookings, booking, rock, service } = await setupWithBooking();

      await failedCancel(service, callerId, booking.id);

      expect(await bookings.findById(booking.id)).toEqual(booking);
      expect(await seatsOf(events, rock.id)).toBe(7);
    });
  });

  it('applies the owner check to an already cancelled booking too (403, state unchanged)', async () => {
    const events = new InMemoryEventRepository();
    const bookings = new InMemoryBookingRepository(events);
    let now = NOW;
    const service = new BookingService(bookings, events, { now: () => now });
    const rock = await events.create(eventData({ seatsAvailable: 10 }));
    const booking = await service.book({ userId: OWNER_ID, eventId: rock.id, tickets: 3 });
    now = CANCEL_TIME;
    await service.cancel(OWNER_ID, booking.id);
    const cancelled = await bookings.findById(booking.id);
    expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelledAt: CANCEL_TIME });
    const cancel = jest.spyOn(bookings, 'cancel');

    const error = await failedCancel(service, 'user-2', booking.id);

    expect(error).toMatchObject({ statusCode: 403, code: 'NOT_BOOKING_OWNER' });
    expect(cancel).not.toHaveBeenCalled();
    expect(await bookings.findById(booking.id)).toEqual(cancelled);
    expect(await seatsOf(events, rock.id)).toBe(10);
  });

  describe('when the booking disappears between the read and the write', () => {
    /** Right after the service reads the booking, it is removed from the fake. */
    async function setupVanishingBooking() {
      const context = await setupWithBooking();
      const { bookings, booking } = context;
      const readBooking = bookings.findById.bind(bookings);
      jest.spyOn(bookings, 'findById').mockImplementationOnce(async (id) => {
        const snapshot = await readBooking(id);
        bookings.bookings.splice(
          bookings.bookings.findIndex((candidate) => candidate.id === booking.id),
          1,
        );
        return snapshot;
      });
      return context;
    }

    it('rejects with the same 404 NOT_FOUND "Booking not found" from the repository', async () => {
      const { booking, service } = await setupVanishingBooking();

      const error = await failedCancel(service, OWNER_ID, booking.id);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Booking not found',
      });
    });

    it('leaves the seats unchanged', async () => {
      const { events, booking, rock, service } = await setupVanishingBooking();

      await failedCancel(service, OWNER_ID, booking.id);

      expect(await seatsOf(events, rock.id)).toBe(7);
    });
  });
});

describe('BookingService.cancel after the event has started', () => {
  const START = new Date('2026-12-12T11:00:00.000Z');

  /**
   * Rock starts at START (one hour after NOW) with 10 seats; the owner books 3 at NOW. The
   * returned `moveClockTo` sets the time the cancel happens at.
   */
  async function setupStartingEvent() {
    const events = new InMemoryEventRepository();
    const bookings = new InMemoryBookingRepository(events);
    let now = NOW;
    const service = new BookingService(bookings, events, { now: () => now });
    const rock = await events.create(eventData({ dateTime: START, seatsAvailable: 10 }));
    const booking = await service.book({ userId: USER_ID, eventId: rock.id, tickets: 3 });
    const moveClockTo = (instant: Date): void => {
      now = instant;
    };
    return { events, bookings, service, rock, booking, moveClockTo };
  }

  async function failedCancel(
    service: BookingService,
    userId: string,
    bookingId: string,
  ): Promise<unknown> {
    return service.cancel(userId, bookingId).then(
      () => 'cancel unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  it('still cancels one second before the event starts', async () => {
    const { events, service, rock, booking, moveClockTo } = await setupStartingEvent();
    moveClockTo(new Date(START.getTime() - 1000));

    const cancelled = await service.cancel(USER_ID, booking.id).catch(() => undefined);

    expect(cancelled?.status).toBe('CANCELLED');
    expect((await events.findById(rock.id))?.seatsAvailable).toBe(10);
  });

  describe.each([
    ['exactly at start', START],
    ['one second after start', new Date(START.getTime() + 1000)],
    ['a day after start', new Date(START.getTime() + 24 * 60 * 60 * 1000)],
  ])('%s', (_label, cancelTime) => {
    it('rejects with a 400 EVENT_ALREADY_STARTED error', async () => {
      const { service, booking, moveClockTo } = await setupStartingEvent();
      moveClockTo(cancelTime);

      const error = await failedCancel(service, USER_ID, booking.id);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'EVENT_ALREADY_STARTED',
        message: 'This event has already started',
      });
    });

    it('never reveals the event time', async () => {
      const { service, booking, moveClockTo } = await setupStartingEvent();
      moveClockTo(cancelTime);

      const error = await failedCancel(service, USER_ID, booking.id);

      expect(error).toBeInstanceOf(AppError);
      const { message, details } = error as AppError;
      expect(JSON.stringify({ message, details })).not.toMatch(/\d/);
    });

    it('never calls repository cancel', async () => {
      const { bookings, service, booking, moveClockTo } = await setupStartingEvent();
      moveClockTo(cancelTime);
      const cancel = jest.spyOn(bookings, 'cancel');

      await failedCancel(service, USER_ID, booking.id);

      expect(cancel).not.toHaveBeenCalled();
    });

    it('leaves the booking and the seats unchanged', async () => {
      const { events, bookings, service, rock, booking, moveClockTo } = await setupStartingEvent();
      moveClockTo(cancelTime);

      await failedCancel(service, USER_ID, booking.id);

      expect(await bookings.findById(booking.id)).toEqual(booking);
      expect((await events.findById(rock.id))?.seatsAvailable).toBe(7);
    });
  });

  it('checks the owner before the start: a non-owner on a started event gets 403', async () => {
    const { service, booking, moveClockTo } = await setupStartingEvent();
    moveClockTo(START);

    const error = await failedCancel(service, 'user-2', booking.id);

    expect(error).toMatchObject({ statusCode: 403, code: 'NOT_BOOKING_OWNER' });
  });
});

describe('BookingService.cancel an already cancelled booking', () => {
  const START = new Date('2026-12-12T11:00:00.000Z');
  const FIRST_CANCEL = new Date('2026-12-12T10:15:00.000Z');
  const SECOND_CANCEL = new Date('2026-12-12T10:30:00.000Z');

  /**
   * Rock starts at START (one hour after NOW) with 10 seats; the owner books 3 at NOW (7 left)
   * and cancels at FIRST_CANCEL (10 left). `moveClockTo` sets the time of the next cancel.
   */
  async function setupCancelledBooking() {
    const events = new InMemoryEventRepository();
    const bookings = new InMemoryBookingRepository(events);
    let now = NOW;
    const service = new BookingService(bookings, events, { now: () => now });
    const rock = await events.create(eventData({ dateTime: START, seatsAvailable: 10 }));
    const booked = await service.book({ userId: USER_ID, eventId: rock.id, tickets: 3 });
    now = FIRST_CANCEL;
    const cancelled = await service.cancel(USER_ID, booked.id);
    now = SECOND_CANCEL;
    const moveClockTo = (instant: Date): void => {
      now = instant;
    };
    return { events, bookings, service, rock, cancelled, moveClockTo };
  }

  async function failedCancel(service: BookingService, bookingId: string): Promise<unknown> {
    return service.cancel(USER_ID, bookingId).then(
      () => 'cancel unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  it('rejects a second cancel with a 409 BOOKING_ALREADY_CANCELLED error', async () => {
    const { service, cancelled } = await setupCancelledBooking();

    const error = await failedCancel(service, cancelled.id);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 409,
      code: 'BOOKING_ALREADY_CANCELLED',
      message: 'This booking is already cancelled',
    });
  });

  it('never reveals any date', async () => {
    const { service, cancelled } = await setupCancelledBooking();

    const error = await failedCancel(service, cancelled.id);

    expect(error).toBeInstanceOf(AppError);
    const { message, details } = error as AppError;
    expect(JSON.stringify({ message, details })).not.toMatch(/\d/);
  });

  it('never calls repository cancel', async () => {
    const { bookings, service, cancelled } = await setupCancelledBooking();
    const cancel = jest.spyOn(bookings, 'cancel');

    await failedCancel(service, cancelled.id);

    expect(cancel).not.toHaveBeenCalled();
  });

  it('changes nothing: seats are not returned twice and cancelledAt keeps its first value', async () => {
    const { events, bookings, service, rock, cancelled } = await setupCancelledBooking();

    await failedCancel(service, cancelled.id);

    expect((await events.findById(rock.id))?.seatsAvailable).toBe(10);
    expect(await bookings.findById(cancelled.id)).toEqual(cancelled);
    expect(cancelled.cancelledAt).toEqual(FIRST_CANCEL);
  });

  it('checks "already cancelled" before "started": a cancelled booking on a started event -> 409', async () => {
    const { service, cancelled, moveClockTo } = await setupCancelledBooking();
    moveClockTo(START);

    const error = await failedCancel(service, cancelled.id);

    expect(error).toMatchObject({ statusCode: 409, code: 'BOOKING_ALREADY_CANCELLED' });
  });

  describe('when a concurrent cancel wins between the read and the write', () => {
    const RACE_CANCEL = new Date('2026-12-12T10:20:00.000Z');

    /**
     * A CONFIRMED booking of 3 (7 seats left). Right after the service reads it, the same
     * booking is cancelled directly through the fake, so the service's write finds it
     * already CANCELLED.
     */
    async function setupLostCancelRace() {
      const context = setup();
      const { events, bookings, service } = context;
      const rock = await events.create(eventData({ dateTime: START, seatsAvailable: 10 }));
      const booked = await service.book({ userId: USER_ID, eventId: rock.id, tickets: 3 });
      const readBooking = bookings.findById.bind(bookings);
      jest.spyOn(bookings, 'findById').mockImplementationOnce(async (id) => {
        const snapshot = await readBooking(id);
        await bookings.cancel(booked.id, RACE_CANCEL);
        return snapshot;
      });
      return { ...context, rock, booked };
    }

    it('rejects with the same 409 BOOKING_ALREADY_CANCELLED from the repository', async () => {
      const { service, booked } = await setupLostCancelRace();

      const error = await failedCancel(service, booked.id);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 409,
        code: 'BOOKING_ALREADY_CANCELLED',
        message: 'This booking is already cancelled',
      });
    });

    it('returns the seats exactly once and keeps the winning cancelledAt', async () => {
      const { events, bookings, service, rock, booked } = await setupLostCancelRace();

      await failedCancel(service, booked.id);

      expect((await events.findById(rock.id))?.seatsAvailable).toBe(10);
      expect(await bookings.findById(booked.id)).toMatchObject({
        status: 'CANCELLED',
        cancelledAt: RACE_CANCEL,
      });
    });
  });
});
