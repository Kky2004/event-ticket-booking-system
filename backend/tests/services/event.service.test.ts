import { ConflictError, ValidationError } from '../../src/errors/httpErrors';
import { Prisma } from '../../src/generated/prisma/client';
import { Category } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { EventService, type CreateEventInput } from '../../src/services/event.service';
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
