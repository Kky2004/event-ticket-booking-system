import { AppError } from '../../src/errors/AppError';
import { ConflictError, NotFoundError, ValidationError } from '../../src/errors/httpErrors';
import { Prisma } from '../../src/generated/prisma/client';
import { Category } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import {
  EventService,
  type CreateEventInput,
  type UpdateEventInput,
} from '../../src/services/event.service';
import type { EventSearchFilters } from '../../src/repositories/event.repository';
import { BookingService } from '../../src/services/booking.service';
import { InMemoryBookingRepository } from '../helpers/fakes/inMemoryBookingRepository';
import { InMemoryEventRepository } from '../helpers/fakes/inMemoryEventRepository';

const NOW = new Date('2026-12-12T10:00:00.000Z');

const input: CreateEventInput = {
  eventCode: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: Category.CONCERT,
  dateTime: new Date('2027-03-01T19:30:00.000Z'),
  ticketPrice: '49.99',
  seatsAvailable: 200,
};

function setup() {
  const events = new InMemoryEventRepository();
  const clock: Clock = { now: () => NOW };
  const service = new EventService(events, clock);
  return { events, service };
}

/**
 * Runs a create expected to fail and returns the rejection reason. If it succeeds instead,
 * returns a marker string, so the caller's assertions (not this helper) report the failure.
 */
async function failedCreate(service: EventService, data: CreateEventInput): Promise<unknown> {
  return service.create(data).then(
    () => 'create unexpectedly succeeded',
    (error: unknown) => error,
  );
}

describe('EventService.create', () => {
  it('persists the event with the given fields', async () => {
    const { events, service } = setup();

    await service.create(input).catch(() => undefined);

    expect(events.events).toHaveLength(1);
    expect(events.events[0]).toMatchObject({
      eventCode: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      dateTime: new Date('2027-03-01T19:30:00.000Z'),
      seatsAvailable: 200,
    });
  });

  it('returns the stored event', async () => {
    const { events, service } = setup();

    const event = await service.create(input).catch(() => undefined);

    expect(event).toBeDefined();
    expect(event).toBe(events.events[0]);
    expect(event?.id).toEqual(expect.any(String));
  });

  it('stores ticketPrice as a Prisma.Decimal with the exact value', async () => {
    const { events, service } = setup();

    await service.create(input).catch(() => undefined);

    const price = events.events[0]?.ticketPrice;
    expect(price).toBeInstanceOf(Prisma.Decimal);
    expect(price?.toFixed(2)).toBe('49.99');
  });

  it('accepts ticketPrice given as a Prisma.Decimal', async () => {
    const { events, service } = setup();

    await service
      .create({ ...input, ticketPrice: new Prisma.Decimal('19.99') })
      .catch(() => undefined);

    const price = events.events[0]?.ticketPrice;
    expect(price).toBeInstanceOf(Prisma.Decimal);
    expect(price?.equals('19.99')).toBe(true);
  });

  it('rejects a dateTime in the past with ValidationError (400) on dateTime', async () => {
    const { service } = setup();

    const error = await failedCreate(service, {
      ...input,
      dateTime: new Date('2026-12-11T19:30:00.000Z'),
    });

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details: [{ path: 'dateTime', message: 'Event date and time must be in the future' }],
    });
  });

  it('rejects a dateTime equal to the current time', async () => {
    const { service } = setup();

    const error = await failedCreate(service, { ...input, dateTime: new Date(NOW) });

    expect(error).toBeInstanceOf(ValidationError);
  });

  it('never calls repository create when the dateTime is in the past', async () => {
    const { events, service } = setup();
    const createSpy = jest.spyOn(events, 'create');

    await failedCreate(service, { ...input, dateTime: new Date('2026-12-11T19:30:00.000Z') });

    expect(createSpy).not.toHaveBeenCalled();
  });
});

describe('EventService.create with a duplicate eventCode', () => {
  async function existingEvent() {
    const context = setup();
    await context.service.create(input);
    return context;
  }

  it('rejects an existing code with ConflictError EVENT_CODE_TAKEN (409)', async () => {
    const { service } = await existingEvent();

    const error = await failedCreate(service, { ...input, name: 'Another Night' });

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({
      statusCode: 409,
      code: 'EVENT_CODE_TAKEN',
      message: 'An event with this event code already exists',
    });
  });

  it('treats a code differing only in case or surrounding spaces as a duplicate', async () => {
    const { service } = await existingEvent();

    const error = await failedCreate(service, { ...input, eventCode: '  rock-2027 ' });

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ code: 'EVENT_CODE_TAKEN' });
  });

  it('never calls repository create for a duplicate code', async () => {
    const { events, service } = await existingEvent();
    const createSpy = jest.spyOn(events, 'create');

    await failedCreate(service, { ...input, eventCode: 'Rock-2027' });

    expect(createSpy).not.toHaveBeenCalled();
    expect(events.events).toHaveLength(1);
  });

  it('reports the past date, not the duplicate, when both apply (400 before any lookup)', async () => {
    const { events, service } = await existingEvent();
    const findSpy = jest.spyOn(events, 'findByCode');

    const error = await failedCreate(service, {
      ...input,
      dateTime: new Date('2026-12-11T19:30:00.000Z'),
    });

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({ details: [{ path: 'dateTime' }] });
    expect(findSpy).not.toHaveBeenCalled();
  });
});

describe('EventService.create eventCode normalisation', () => {
  it('stores the code trimmed and uppercase, and returns it that way', async () => {
    const { events, service } = setup();

    const event = await service
      .create({ ...input, eventCode: '  rock-2027  ' })
      .catch(() => undefined);

    expect(events.events[0]?.eventCode).toBe('ROCK-2027');
    expect(event?.eventCode).toBe('ROCK-2027');
  });

  it('rejects a code that is empty after trimming with ValidationError on eventCode', async () => {
    const { events, service } = setup();

    const error = await failedCreate(service, { ...input, eventCode: '   ' });

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details: [{ path: 'eventCode', message: 'Event code must not be empty' }],
    });
    expect(events.events).toHaveLength(0);
  });
});

describe('EventService.listUpcoming', () => {
  const SECOND_MS = 1000;

  /** Stores an event directly in the fake (no future-date check), at `dateTime`. */
  async function store(
    events: InMemoryEventRepository,
    eventCode: string,
    dateTime: Date,
  ): Promise<void> {
    await events.create({ ...input, eventCode, dateTime, ticketPrice: new Prisma.Decimal('10') });
  }

  async function listedCodes(service: EventService): Promise<string[] | undefined> {
    const listed = await service.listUpcoming().catch(() => undefined);
    return listed?.map((event) => event.eventCode);
  }

  it('excludes an event exactly at now and includes one a second later', async () => {
    const { events, service } = setup();
    await store(events, 'AT-NOW', new Date(NOW));
    await store(events, 'NEXT-SECOND', new Date(NOW.getTime() + SECOND_MS));
    await store(events, 'YESTERDAY', new Date(NOW.getTime() - 24 * 60 * 60 * SECOND_MS));

    expect(await listedCodes(service)).toEqual(['NEXT-SECOND']);
  });

  it('asks the repository for events after the injected clock time', async () => {
    const { events, service } = setup();
    const findSpy = jest.spyOn(events, 'findUpcoming');

    await service.listUpcoming().catch(() => undefined);

    expect(findSpy).toHaveBeenCalledWith(NOW);
  });

  it('sorts by dateTime ascending even when stored in scrambled order', async () => {
    const { events, service } = setup();
    await store(events, 'THIRD', new Date('2027-03-03T10:00:00.000Z'));
    await store(events, 'FIRST', new Date('2027-03-01T10:00:00.000Z'));
    await store(events, 'SECOND', new Date('2027-03-02T10:00:00.000Z'));

    expect(await listedCodes(service)).toEqual(['FIRST', 'SECOND', 'THIRD']);
  });

  it('orders events at the same dateTime by eventCode', async () => {
    const { events, service } = setup();
    const sameTime = new Date('2027-03-01T10:00:00.000Z');
    await store(events, 'B-CODE', sameTime);
    await store(events, 'C-CODE', sameTime);
    await store(events, 'A-CODE', sameTime);

    expect(await listedCodes(service)).toEqual(['A-CODE', 'B-CODE', 'C-CODE']);
  });

  it('returns an empty list when nothing is upcoming', async () => {
    const { service } = setup();

    expect(await listedCodes(service)).toEqual([]);
  });
});

describe('EventService.update', () => {
  const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

  async function storedEvent(dateTime: Date = input.dateTime) {
    const context = setup();
    const event = await context.events.create({
      ...input,
      dateTime,
      ticketPrice: new Prisma.Decimal('49.99'),
    });
    return { ...context, event };
  }

  /** Runs an update expected to fail and returns the rejection reason (or a marker string). */
  async function failedUpdate(
    service: EventService,
    id: string,
    changes: UpdateEventInput,
  ): Promise<unknown> {
    return service.update(id, changes).then(
      () => 'update unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  it('changes only the provided fields and returns the updated event', async () => {
    const { events, service, event } = await storedEvent();

    const updated = await service
      .update(event.id, { name: 'Rock Night II', venue: 'Main Stadium' })
      .catch(() => undefined);

    expect(updated).toBeDefined();
    expect(events.events[0]).toMatchObject({
      id: event.id,
      eventCode: 'ROCK-2027',
      name: 'Rock Night II',
      venue: 'Main Stadium',
      category: 'CONCERT',
      dateTime: input.dateTime,
      seatsAvailable: 200,
    });
    expect(events.events[0]?.ticketPrice.toFixed(2)).toBe('49.99');
    expect(updated).toEqual(events.events[0]);
  });

  it('stores a new ticketPrice as an exact Prisma.Decimal', async () => {
    const { events, service, event } = await storedEvent();

    await service.update(event.id, { ticketPrice: '19.99' }).catch(() => undefined);

    const price = events.events[0]?.ticketPrice;
    expect(price).toBeInstanceOf(Prisma.Decimal);
    expect(price?.toFixed(2)).toBe('19.99');
  });

  it('normalises a new eventCode (trim + uppercase)', async () => {
    const { events, service, event } = await storedEvent();

    await service.update(event.id, { eventCode: '  jazz-2027 ' }).catch(() => undefined);

    expect(events.events[0]?.eventCode).toBe('JAZZ-2027');
  });

  it('rejects an eventCode that is empty after trimming with ValidationError on eventCode', async () => {
    const { events, service, event } = await storedEvent();
    const updateSpy = jest.spyOn(events, 'update');

    const error = await failedUpdate(service, event.id, { eventCode: '   ' });

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({ details: [{ path: 'eventCode' }] });
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('rejects an unknown id with 404 NOT_FOUND "Event not found"', async () => {
    const { service } = await storedEvent();

    const error = await failedUpdate(service, UNKNOWN_ID, { name: 'Anything' });

    expect(error).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Event not found',
    });
  });

  it('rejects a dateTime in the past with ValidationError on dateTime and never updates', async () => {
    const { events, service, event } = await storedEvent();
    const updateSpy = jest.spyOn(events, 'update');

    const error = await failedUpdate(service, event.id, {
      dateTime: new Date('2026-12-11T19:30:00.000Z'),
    });

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({
      details: [{ path: 'dateTime', message: 'Event date and time must be in the future' }],
    });
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('reports 404 for an unknown id even when the dateTime is also in the past', async () => {
    const { service } = await storedEvent();

    const error = await failedUpdate(service, UNKNOWN_ID, {
      dateTime: new Date('2026-12-11T19:30:00.000Z'),
    });

    expect(error).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });

  it('allows editing other fields of an event that has already started', async () => {
    const { events, service, event } = await storedEvent(new Date('2026-12-12T09:00:00.000Z'));

    const updated = await service.update(event.id, { venue: 'Moved Hall' }).catch(() => undefined);

    expect(updated).toBeDefined();
    expect(events.events[0]?.venue).toBe('Moved Hall');
  });
});

describe('EventService.update with an eventCode', () => {
  const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

  /** Two stored events: ROCK-2027 (the one being edited) and JAZZ-2027 (another event). */
  async function twoEvents() {
    const context = setup();
    const price = new Prisma.Decimal('49.99');
    const rock = await context.events.create({
      ...input,
      eventCode: 'ROCK-2027',
      ticketPrice: price,
    });
    const jazz = await context.events.create({
      ...input,
      eventCode: 'JAZZ-2027',
      ticketPrice: price,
    });
    return { ...context, rock, jazz };
  }

  async function failedUpdate(
    service: EventService,
    id: string,
    changes: UpdateEventInput,
  ): Promise<unknown> {
    return service.update(id, changes).then(
      () => 'update unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  it("accepts the event's own code in a different case and with spaces", async () => {
    const { events, service, rock } = await twoEvents();

    const updated = await service
      .update(rock.id, { eventCode: ' rock-2027 ', name: 'Renamed' })
      .catch(() => undefined);

    expect(updated).toMatchObject({ eventCode: 'ROCK-2027', name: 'Renamed' });
    expect(events.events.find((event) => event.id === rock.id)?.name).toBe('Renamed');
  });

  it("rejects another event's code with ConflictError EVENT_CODE_TAKEN (409) and writes nothing", async () => {
    const { events, service, rock } = await twoEvents();
    const updateSpy = jest.spyOn(events, 'update');

    const error = await failedUpdate(service, rock.id, {
      eventCode: 'Jazz-2027 ',
      name: 'Renamed',
    });

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({
      statusCode: 409,
      code: 'EVENT_CODE_TAKEN',
      message: 'An event with this event code already exists',
    });
    expect(updateSpy).not.toHaveBeenCalled();
    expect(events.events.find((event) => event.id === rock.id)?.name).toBe('Rock Night');
  });

  it('reports the past dateTime, not the conflict, when both apply', async () => {
    const { service, rock } = await twoEvents();

    const error = await failedUpdate(service, rock.id, {
      eventCode: 'JAZZ-2027',
      dateTime: new Date('2026-12-11T19:30:00.000Z'),
    });

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({ details: [{ path: 'dateTime' }] });
  });

  it('reports 404 for an unknown id even when the code conflicts', async () => {
    const { service } = await twoEvents();

    const error = await failedUpdate(service, UNKNOWN_ID, { eventCode: 'JAZZ-2027' });

    expect(error).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });
});

describe('EventService.delete', () => {
  const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

  async function twoStoredEvents() {
    const context = setup();
    const price = new Prisma.Decimal('49.99');
    const rock = await context.events.create({
      ...input,
      eventCode: 'ROCK-2027',
      ticketPrice: price,
    });
    const jazz = await context.events.create({
      ...input,
      eventCode: 'JAZZ-2027',
      ticketPrice: price,
    });
    return { ...context, rock, jazz };
  }

  it('removes the event and leaves the others', async () => {
    const { events, service, rock, jazz } = await twoStoredEvents();

    await service.delete(rock.id).catch(() => undefined);

    expect(events.events.map((event) => event.id)).toEqual([jazz.id]);
  });

  it('rejects an unknown id with 404 NOT_FOUND and never calls repository delete', async () => {
    const { events, service } = await twoStoredEvents();
    const deleteSpy = jest.spyOn(events, 'delete');

    const error = await service.delete(UNKNOWN_ID).then(
      () => 'delete unexpectedly succeeded',
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(NotFoundError);
    expect(error).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', message: 'Event not found' });
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(events.events).toHaveLength(2);
  });
});

describe('EventService.search with no filters', () => {
  const SECOND_MS = 1000;

  /** Stores an event directly in the fake (no future-date check), at `dateTime`. */
  async function store(
    events: InMemoryEventRepository,
    eventCode: string,
    dateTime: Date,
  ): Promise<void> {
    await events.create({ ...input, eventCode, dateTime, ticketPrice: new Prisma.Decimal('10') });
  }

  async function searchedCodes(service: EventService): Promise<string[] | undefined> {
    const found = await service.search({}).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it('excludes an event exactly at now and includes one a second later', async () => {
    const { events, service } = setup();
    await store(events, 'AT-NOW', new Date(NOW));
    await store(events, 'NEXT-SECOND', new Date(NOW.getTime() + SECOND_MS));
    await store(events, 'YESTERDAY', new Date(NOW.getTime() - 24 * 60 * 60 * SECOND_MS));

    expect(await searchedCodes(service)).toEqual(['NEXT-SECOND']);
  });

  it('passes the filters and the injected clock time to the repository', async () => {
    const { events, service } = setup();
    const searchSpy = jest.spyOn(events, 'search');

    await service.search({}).catch(() => undefined);

    expect(searchSpy).toHaveBeenCalledWith({}, NOW);
  });

  it('sorts by dateTime ascending, ties by eventCode', async () => {
    const { events, service } = setup();
    const sameTime = new Date('2027-03-02T10:00:00.000Z');
    await store(events, 'LAST', new Date('2027-03-03T10:00:00.000Z'));
    await store(events, 'TIE-B', sameTime);
    await store(events, 'FIRST', new Date('2027-03-01T10:00:00.000Z'));
    await store(events, 'TIE-A', sameTime);

    expect(await searchedCodes(service)).toEqual(['FIRST', 'TIE-A', 'TIE-B', 'LAST']);
  });

  it('returns the same events as listUpcoming', async () => {
    const { events, service } = setup();
    await store(events, 'PAST', new Date(NOW.getTime() - SECOND_MS));
    await store(events, 'LATER', new Date('2027-05-01T10:00:00.000Z'));
    await store(events, 'SOONER', new Date('2027-04-01T10:00:00.000Z'));

    const searched = await service.search({}).catch(() => undefined);

    expect(searched).toEqual(await service.listUpcoming());
  });

  it('returns an empty list when nothing is upcoming', async () => {
    const { service } = setup();

    expect(await searchedCodes(service)).toEqual([]);
  });
});

describe('EventService.search by name and venue', () => {
  /** Stores an upcoming event directly in the fake with the given code, name and venue. */
  async function store(
    events: InMemoryEventRepository,
    eventCode: string,
    name: string,
    venue: string,
    dateTime = new Date('2027-03-01T10:00:00.000Z'),
  ): Promise<void> {
    await events.create({
      ...input,
      eventCode,
      name,
      venue,
      dateTime,
      ticketPrice: new Prisma.Decimal('10'),
    });
  }

  async function storeSample(events: InMemoryEventRepository): Promise<void> {
    await store(events, 'ROCK-ARENA', 'Rock Night', 'City Arena');
    await store(events, 'ROCK-HALL', 'Classic Rock Legends', 'Blue Hall');
    await store(events, 'JAZZ-ARENA', 'Jazz Evening', 'Arena North');
  }

  async function searchedCodes(
    service: EventService,
    filters: EventSearchFilters,
  ): Promise<string[] | undefined> {
    const found = await service.search(filters).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it('matches part of the name, ignoring case', async () => {
    const { events, service } = setup();
    await storeSample(events);

    expect(await searchedCodes(service, { name: 'rOcK' })).toEqual(['ROCK-ARENA', 'ROCK-HALL']);
  });

  it('matches part of the venue, ignoring case', async () => {
    const { events, service } = setup();
    await storeSample(events);

    expect(await searchedCodes(service, { venue: 'ARENA' })).toEqual(['JAZZ-ARENA', 'ROCK-ARENA']);
  });

  it('requires both to match when name and venue are given', async () => {
    const { events, service } = setup();
    await storeSample(events);

    expect(await searchedCodes(service, { name: 'rock', venue: 'arena' })).toEqual(['ROCK-ARENA']);
  });

  it('returns an empty list when nothing matches', async () => {
    const { events, service } = setup();
    await storeSample(events);

    expect(await searchedCodes(service, { name: 'opera' })).toEqual([]);
  });

  it('still excludes events that are not upcoming and keeps the sort order', async () => {
    const { events, service } = setup();
    await store(events, 'ROCK-LATE', 'Rock Late', 'Hall', new Date('2027-05-01T10:00:00.000Z'));
    await store(events, 'ROCK-PAST', 'Rock Past', 'Hall', new Date(NOW.getTime() - 1000));
    await store(events, 'ROCK-SOON', 'Rock Soon', 'Hall', new Date('2027-04-01T10:00:00.000Z'));

    expect(await searchedCodes(service, { name: 'rock' })).toEqual(['ROCK-SOON', 'ROCK-LATE']);
  });

  it('passes the filters and the injected clock time to the repository', async () => {
    const { events, service } = setup();
    const searchSpy = jest.spyOn(events, 'search');

    await service.search({ name: 'rock', venue: 'arena' }).catch(() => undefined);

    expect(searchSpy).toHaveBeenCalledWith({ name: 'rock', venue: 'arena' }, NOW);
  });
});

describe('EventService.search by category', () => {
  /** Stores an upcoming event directly in the fake. */
  async function store(
    events: InMemoryEventRepository,
    eventCode: string,
    category: Category,
    name = 'Some Event',
    dateTime = new Date('2027-03-01T10:00:00.000Z'),
  ): Promise<void> {
    await events.create({
      ...input,
      eventCode,
      category,
      name,
      dateTime,
      ticketPrice: new Prisma.Decimal('10'),
    });
  }

  async function storeOnePerCategory(events: InMemoryEventRepository): Promise<void> {
    await store(events, 'CONCERT-1', Category.CONCERT);
    await store(events, 'CONFERENCE-1', Category.CONFERENCE);
    await store(events, 'SPORTS-1', Category.SPORTS);
    await store(events, 'THEATRE-1', Category.THEATRE);
  }

  async function searchedCodes(
    service: EventService,
    filters: EventSearchFilters,
  ): Promise<string[] | undefined> {
    const found = await service.search(filters).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it.each(Object.values(Category))('returns only %s events', async (category) => {
    const { events, service } = setup();
    await storeOnePerCategory(events);

    expect(await searchedCodes(service, { category })).toEqual([`${category}-1`]);
  });

  it('combines category with name (AND)', async () => {
    const { events, service } = setup();
    await store(events, 'ROCK-CONCERT', Category.CONCERT, 'Rock Night');
    await store(events, 'JAZZ-CONCERT', Category.CONCERT, 'Jazz Evening');
    await store(events, 'ROCK-THEATRE', Category.THEATRE, 'Rock Opera');

    expect(await searchedCodes(service, { category: Category.CONCERT, name: 'rock' })).toEqual([
      'ROCK-CONCERT',
    ]);
  });

  it('still excludes events that are not upcoming and keeps the sort order', async () => {
    const { events, service } = setup();
    const late = new Date('2027-05-01T10:00:00.000Z');
    const soon = new Date('2027-04-01T10:00:00.000Z');
    await store(events, 'LATE', Category.SPORTS, 'Late', late);
    await store(events, 'PAST', Category.SPORTS, 'Past', new Date(NOW.getTime() - 1000));
    await store(events, 'SOON', Category.SPORTS, 'Soon', soon);

    expect(await searchedCodes(service, { category: Category.SPORTS })).toEqual(['SOON', 'LATE']);
  });

  it('returns an empty list when no event has that category', async () => {
    const { events, service } = setup();
    await store(events, 'CONCERT-1', Category.CONCERT);

    expect(await searchedCodes(service, { category: Category.SPORTS })).toEqual([]);
  });

  it('passes the category to the repository with the injected clock time', async () => {
    const { events, service } = setup();
    const searchSpy = jest.spyOn(events, 'search');

    await service.search({ category: Category.THEATRE }).catch(() => undefined);

    expect(searchSpy).toHaveBeenCalledWith({ category: Category.THEATRE }, NOW);
  });
});

/**
 * How the cutoff and the range combine: an event is returned only if
 * dateTime > now (strict, the upcoming rule) AND from <= dateTime <= to (both inclusive).
 * So the effective lower bound is the later of the two; a `from` at or before now never
 * brings back an event that has started.
 */
describe('EventService.search by date range', () => {
  const HOUR_MS = 60 * 60 * 1000;

  /** NOW plus `hours` (negative for the past). */
  function at(hours: number): Date {
    return new Date(NOW.getTime() + hours * HOUR_MS);
  }

  async function store(
    events: InMemoryEventRepository,
    eventCode: string,
    dateTime: Date,
    category: Category = Category.CONCERT,
  ): Promise<void> {
    await events.create({
      ...input,
      eventCode,
      dateTime,
      category,
      ticketPrice: new Prisma.Decimal('10'),
    });
  }

  async function searchedCodes(
    service: EventService,
    filters: EventSearchFilters,
  ): Promise<string[] | undefined> {
    const found = await service.search(filters).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  /** Events at NOW+9h, +10h (from), +15h, +20h (to) and +21h. */
  async function storeAroundRange(events: InMemoryEventRepository): Promise<void> {
    await store(events, 'BEFORE-FROM', new Date(at(10).getTime() - 1000));
    await store(events, 'AT-FROM', at(10));
    await store(events, 'INSIDE', at(15));
    await store(events, 'AT-TO', at(20));
    await store(events, 'AFTER-TO', new Date(at(20).getTime() + 1000));
  }

  it('includes events exactly at from and exactly at to, excludes those just outside', async () => {
    const { events, service } = setup();
    await storeAroundRange(events);

    expect(await searchedCodes(service, { from: at(10), to: at(20) })).toEqual([
      'AT-FROM',
      'INSIDE',
      'AT-TO',
    ]);
  });

  it('applies from alone as an inclusive lower bound', async () => {
    const { events, service } = setup();
    await storeAroundRange(events);

    expect(await searchedCodes(service, { from: at(15) })).toEqual(['INSIDE', 'AT-TO', 'AFTER-TO']);
  });

  it('applies to alone as an inclusive upper bound, still upcoming only', async () => {
    const { events, service } = setup();
    await store(events, 'PAST', at(-1));
    await storeAroundRange(events);

    expect(await searchedCodes(service, { to: at(10) })).toEqual(['BEFORE-FROM', 'AT-FROM']);
  });

  it('matches only events at exactly that instant when from equals to', async () => {
    const { events, service } = setup();
    await storeAroundRange(events);

    expect(await searchedCodes(service, { from: at(15), to: at(15) })).toEqual(['INSIDE']);
  });

  it('does not bring back past events when from is in the past', async () => {
    const { events, service } = setup();
    await store(events, 'PAST', at(-2));
    await store(events, 'UPCOMING', at(2));

    expect(await searchedCodes(service, { from: at(-5), to: at(5) })).toEqual(['UPCOMING']);
  });

  it('excludes an event exactly at now even when from equals now (strict cutoff wins)', async () => {
    const { events, service } = setup();
    await store(events, 'AT-NOW', new Date(NOW));
    await store(events, 'NEXT-SECOND', new Date(NOW.getTime() + 1000));

    expect(await searchedCodes(service, { from: new Date(NOW) })).toEqual(['NEXT-SECOND']);
  });

  it('returns an empty list when to is in the past', async () => {
    const { events, service } = setup();
    await store(events, 'PAST', at(-2));
    await store(events, 'UPCOMING', at(2));

    expect(await searchedCodes(service, { to: at(-1) })).toEqual([]);
  });

  it('combines the range with category (AND)', async () => {
    const { events, service } = setup();
    await store(events, 'CONCERT-IN', at(12), Category.CONCERT);
    await store(events, 'SPORTS-IN', at(13), Category.SPORTS);
    await store(events, 'CONCERT-OUT', at(30), Category.CONCERT);

    expect(
      await searchedCodes(service, { from: at(10), to: at(20), category: Category.CONCERT }),
    ).toEqual(['CONCERT-IN']);
  });

  it('passes the range to the repository with the injected clock time', async () => {
    const { events, service } = setup();
    const searchSpy = jest.spyOn(events, 'search');

    await service.search({ from: at(1), to: at(2) }).catch(() => undefined);

    expect(searchSpy).toHaveBeenCalledWith({ from: at(1), to: at(2) }, NOW);
  });
});

describe('EventService.search by price range', () => {
  const decimal = (value: string) => new Prisma.Decimal(value);
  let minutes = 0;

  /** Stores an upcoming event; each call is one minute later, so results keep insertion order. */
  async function store(
    events: InMemoryEventRepository,
    eventCode: string,
    price: string,
    category: Category = Category.CONCERT,
    dateTime?: Date,
  ): Promise<void> {
    minutes += 1;
    await events.create({
      ...input,
      eventCode,
      category,
      dateTime: dateTime ?? new Date(Date.UTC(2027, 2, 1, 10, minutes)),
      ticketPrice: decimal(price),
    });
  }

  /** FREE 0, BELOW-MIN 19.98, AT-MIN 19.99, INSIDE 25.00, AT-MAX 49.99, ABOVE-MAX 50.00. */
  async function storePriced(events: InMemoryEventRepository): Promise<void> {
    await store(events, 'FREE', '0');
    await store(events, 'BELOW-MIN', '19.98');
    await store(events, 'AT-MIN', '19.99');
    await store(events, 'INSIDE', '25.00');
    await store(events, 'AT-MAX', '49.99');
    await store(events, 'ABOVE-MAX', '50.00');
  }

  async function searchedCodes(
    service: EventService,
    filters: EventSearchFilters,
  ): Promise<string[] | undefined> {
    const found = await service.search(filters).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  beforeEach(() => {
    minutes = 0;
  });

  it('includes events priced exactly at minPrice and maxPrice', async () => {
    const { events, service } = setup();
    await storePriced(events);

    expect(
      await searchedCodes(service, { minPrice: decimal('19.99'), maxPrice: decimal('49.99') }),
    ).toEqual(['AT-MIN', 'INSIDE', 'AT-MAX']);
  });

  it('applies minPrice alone', async () => {
    const { events, service } = setup();
    await storePriced(events);

    expect(await searchedCodes(service, { minPrice: decimal('19.99') })).toEqual([
      'AT-MIN',
      'INSIDE',
      'AT-MAX',
      'ABOVE-MAX',
    ]);
  });

  it('applies maxPrice alone', async () => {
    const { events, service } = setup();
    await storePriced(events);

    expect(await searchedCodes(service, { maxPrice: decimal('19.99') })).toEqual([
      'FREE',
      'BELOW-MIN',
      'AT-MIN',
    ]);
  });

  it('matches only that price when minPrice equals maxPrice', async () => {
    const { events, service } = setup();
    await storePriced(events);

    expect(
      await searchedCodes(service, { minPrice: decimal('19.99'), maxPrice: decimal('19.99') }),
    ).toEqual(['AT-MIN']);
  });

  it('finds free events with maxPrice 0', async () => {
    const { events, service } = setup();
    await storePriced(events);

    expect(await searchedCodes(service, { maxPrice: decimal('0') })).toEqual(['FREE']);
  });

  it('still excludes events that are not upcoming', async () => {
    const { events, service } = setup();
    await store(events, 'PAST', '25.00', Category.CONCERT, new Date(NOW.getTime() - 1000));
    await store(events, 'UPCOMING', '25.00');

    expect(
      await searchedCodes(service, { minPrice: decimal('20'), maxPrice: decimal('30') }),
    ).toEqual(['UPCOMING']);
  });

  it('combines the price range with category (AND)', async () => {
    const { events, service } = setup();
    await store(events, 'CONCERT-IN', '25.00', Category.CONCERT);
    await store(events, 'SPORTS-IN', '25.00', Category.SPORTS);
    await store(events, 'CONCERT-OUT', '99.00', Category.CONCERT);

    expect(
      await searchedCodes(service, {
        minPrice: decimal('20'),
        maxPrice: decimal('30'),
        category: Category.CONCERT,
      }),
    ).toEqual(['CONCERT-IN']);
  });

  it('returns an empty list when no price is in the range', async () => {
    const { events, service } = setup();
    await storePriced(events);

    expect(
      await searchedCodes(service, { minPrice: decimal('60'), maxPrice: decimal('70') }),
    ).toEqual([]);
  });

  it('passes the price range to the repository with the injected clock time', async () => {
    const { events, service } = setup();
    const searchSpy = jest.spyOn(events, 'search');
    const filters = { minPrice: decimal('1.50'), maxPrice: decimal('2') };

    await service.search(filters).catch(() => undefined);

    expect(searchSpy).toHaveBeenCalledWith(filters, NOW);
  });
});

describe('EventService.addSeats', () => {
  async function failedAddSeats(
    service: EventService,
    id: string,
    seats: number,
  ): Promise<unknown> {
    return service.addSeats(id, seats).then(
      () => 'addSeats unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  it('adds the seats: 10 + 50 = 60', async () => {
    const { events, service } = setup();
    const event = await events.create({
      ...input,
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 10,
    });

    await service.addSeats(event.id, 50).catch(() => undefined);

    expect((await events.findById(event.id))?.seatsAvailable).toBe(60);
  });

  it('returns the stored event, with every other field unchanged', async () => {
    const { events, service } = setup();
    const event = await events.create({
      ...input,
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 10,
    });

    const updated = await service.addSeats(event.id, 50).catch(() => undefined);

    expect(updated).toEqual(await events.findById(event.id));
    expect(updated).toEqual({
      ...event,
      seatsAvailable: 60,
      updatedAt: expect.any(Date) as unknown,
    });
  });

  it('reopens a sold-out event: 0 -> 50', async () => {
    const { events, service } = setup();
    const event = await events.create({
      ...input,
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 0,
    });

    const updated = await service.addSeats(event.id, 50).catch(() => undefined);

    expect(updated?.seatsAvailable).toBe(50);
  });

  it('allows adding seats to an event that has already started', async () => {
    const { events, service } = setup();
    const started = await events.create({
      ...input,
      ticketPrice: new Prisma.Decimal('49.99'),
      dateTime: new Date('2026-12-01T19:30:00.000Z'),
      seatsAvailable: 5,
    });

    const updated = await service.addSeats(started.id, 10).catch(() => undefined);

    expect(updated?.seatsAvailable).toBe(15);
  });

  it('leaves other events and existing bookings untouched', async () => {
    const { events, service } = setup();
    const bookings = new InMemoryBookingRepository(events);
    const bookingService = new BookingService(bookings, events, { now: () => NOW });
    const rock = await events.create({
      ...input,
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 10,
    });
    const jazz = await events.create({
      ...input,
      eventCode: 'JAZZ-2027',
      ticketPrice: new Prisma.Decimal('29.99'),
      seatsAvailable: 20,
    });
    const booking = await bookingService.book({ userId: 'user-1', eventId: rock.id, tickets: 3 });
    const jazzBefore = await events.findById(jazz.id);

    await service.addSeats(rock.id, 50).catch(() => undefined);

    expect(await events.findById(jazz.id)).toEqual(jazzBefore);
    expect(bookings.bookings).toEqual([booking]);
  });

  describe('unknown event id', () => {
    it('rejects with NotFoundError 404 "Event not found"', async () => {
      const { service } = setup();

      const error = await failedAddSeats(service, 'no-such-event', 50);

      expect(error).toBeInstanceOf(NotFoundError);
      expect(error).toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Event not found',
      });
    });

    it('never calls repository addSeats', async () => {
      const { events, service } = setup();
      const addSeats = jest.spyOn(events, 'addSeats');

      await failedAddSeats(service, 'no-such-event', 50);

      expect(addSeats).not.toHaveBeenCalled();
    });
  });

  it('rejects with the same 404 when the event is deleted between the read and the write', async () => {
    const { events, service } = setup();
    const event = await events.create({
      ...input,
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 10,
    });
    const readEvent = events.findById.bind(events);
    jest.spyOn(events, 'findById').mockImplementationOnce(async (id) => {
      const snapshot = await readEvent(id);
      await events.delete(event.id);
      return snapshot;
    });

    const error = await failedAddSeats(service, event.id, 50);

    expect(error).toBeInstanceOf(NotFoundError);
    expect(error).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', message: 'Event not found' });
    expect(events.events).toHaveLength(0);
  });
});

describe('EventService.addSeats validation and limit', () => {
  const MAX_SEATS = 2147483647;
  const invalidSeatsMessage = 'Seats must be a whole number from 1 to 2147483647';

  /**
   * Passes a value the type system would refuse as `seats`. The service is the last line of
   * defence for values that reach it from untyped input (JSON bodies), so it must reject them.
   */
  function asSeats(value: unknown): number {
    return value as number;
  }

  async function failedAddSeats(service: EventService, id: string, seats: unknown) {
    return service.addSeats(id, asSeats(seats)).then(
      () => 'addSeats unexpectedly succeeded',
      (error: unknown) => error,
    );
  }

  async function makeEvent(events: InMemoryEventRepository, seatsAvailable: number) {
    return events.create({ ...input, ticketPrice: new Prisma.Decimal('49.99'), seatsAvailable });
  }

  describe.each([
    ['0', 0],
    ['-1', -1],
    ['2.5', 2.5],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['the string "5"', '5'],
    ['null', null],
    ['undefined', undefined],
    ['2147483648 (above the maximum)', MAX_SEATS + 1],
  ])('with seats = %s', (_label, seats) => {
    it('rejects with a 400 INVALID_SEATS error on seats', async () => {
      const { events, service } = setup();
      const event = await makeEvent(events, 10);

      const error = await failedAddSeats(service, event.id, seats);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'INVALID_SEATS',
        message: invalidSeatsMessage,
        details: [{ path: 'seats', message: invalidSeatsMessage }],
      });
    });

    it('never calls repository addSeats', async () => {
      const { events, service } = setup();
      const event = await makeEvent(events, 10);
      const addSeats = jest.spyOn(events, 'addSeats');

      await failedAddSeats(service, event.id, seats);

      expect(addSeats).not.toHaveBeenCalled();
    });

    it('leaves the event unchanged', async () => {
      const { events, service } = setup();
      const event = await makeEvent(events, 10);

      await failedAddSeats(service, event.id, seats);

      expect(await events.findById(event.id)).toEqual(event);
    });
  });

  it('checks seats before the event lookup: invalid seats for an unknown event -> 400', async () => {
    const { events, service } = setup();
    const findById = jest.spyOn(events, 'findById');

    const error = await failedAddSeats(service, 'no-such-event', 0);

    expect(error).toMatchObject({ statusCode: 400, code: 'INVALID_SEATS' });
    expect(findById).not.toHaveBeenCalled();
  });

  it('accepts the smallest valid count, 1', async () => {
    const { events, service } = setup();
    const event = await makeEvent(events, 10);

    const updated = await service.addSeats(event.id, 1).catch(() => undefined);

    expect(updated?.seatsAvailable).toBe(11);
  });

  it('accepts reaching exactly 2147483647 seats', async () => {
    const { events, service } = setup();
    const event = await makeEvent(events, MAX_SEATS - 50);

    const updated = await service.addSeats(event.id, 50).catch(() => undefined);

    expect(updated?.seatsAvailable).toBe(MAX_SEATS);
  });

  describe.each([
    ['one seat past the limit', MAX_SEATS - 50, 51],
    ['an event already at the limit', MAX_SEATS, 1],
    ['the largest valid count on an event with seats', 10, MAX_SEATS],
  ])('exceeding 2147483647: %s', (_label, seatsAvailable, seats) => {
    it('rejects with a 400 SEATS_LIMIT_EXCEEDED error', async () => {
      const { events, service } = setup();
      const event = await makeEvent(events, seatsAvailable);

      const error = await failedAddSeats(service, event.id, seats);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'SEATS_LIMIT_EXCEEDED',
        message: 'Adding these seats would exceed the maximum number of seats for an event',
      });
    });

    it('never reveals any seat count', async () => {
      const { events, service } = setup();
      const event = await makeEvent(events, seatsAvailable);

      const error = await failedAddSeats(service, event.id, seats);

      expect(error).toBeInstanceOf(AppError);
      const { message, details } = error as AppError;
      expect(JSON.stringify({ message, details })).not.toMatch(/\d/);
    });

    it('never calls repository addSeats', async () => {
      const { events, service } = setup();
      const event = await makeEvent(events, seatsAvailable);
      const addSeats = jest.spyOn(events, 'addSeats');

      await failedAddSeats(service, event.id, seats);

      expect(addSeats).not.toHaveBeenCalled();
    });

    it('leaves the event unchanged', async () => {
      const { events, service } = setup();
      const event = await makeEvent(events, seatsAvailable);

      await failedAddSeats(service, event.id, seats);

      expect(await events.findById(event.id)).toEqual(event);
    });
  });

  describe('when another admin adds seats between the read and the write', () => {
    /**
     * The event has 2147483547 seats (100 below the limit). Right after the service reads it,
     * another admin adds 60 through the fake, so the service's 50 would pass the limit.
     */
    async function setupLostRace() {
      const context = setup();
      const { events } = context;
      const event = await makeEvent(events, MAX_SEATS - 100);
      const readEvent = events.findById.bind(events);
      jest.spyOn(events, 'findById').mockImplementationOnce(async (id) => {
        const snapshot = await readEvent(id);
        await events.addSeats(event.id, 60);
        return snapshot;
      });
      return { ...context, event };
    }

    it('rejects with the same 400 SEATS_LIMIT_EXCEEDED from the repository', async () => {
      const { event, service } = await setupLostRace();

      const error = await failedAddSeats(service, event.id, 50);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({ statusCode: 400, code: 'SEATS_LIMIT_EXCEEDED' });
    });

    it("keeps only the other admin's seats", async () => {
      const { events, event, service } = await setupLostRace();

      await failedAddSeats(service, event.id, 50);

      expect((await events.findById(event.id))?.seatsAvailable).toBe(MAX_SEATS - 40);
    });
  });
});
