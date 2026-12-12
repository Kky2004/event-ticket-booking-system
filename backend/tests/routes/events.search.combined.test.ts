import request from 'supertest';
import type { Express } from 'express';
import { Prisma } from '../../src/generated/prisma/client';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Category, Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';

/** The app's clock is fixed here, so the upcoming cutoff is exactly NOW. */
const NOW = new Date('2030-06-15T12:00:00.000Z');
const HOUR_MS = 60 * 60 * 1000;
const SECOND_MS = 1000;

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

/** NOW plus `hours` (negative for the past). */
function at(hours: number): Date {
  return new Date(NOW.getTime() + hours * HOUR_MS);
}

/** All seven parameters; the matching events are CONCERTs at City/North Arena named "Rock". */
const ALL_FILTERS = [
  'name=rock',
  'venue=arena',
  'category=CONCERT',
  `from=${at(10).toISOString()}`,
  `to=${at(20).toISOString()}`,
  'minPrice=19.99',
  'maxPrice=49.99',
].join('&');

interface ListBody {
  events: { eventCode: string }[];
}

interface ErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

/**
 * All filters combine with AND, on top of the upcoming rule (dateTime > NOW). Each MISS-*
 * event fails exactly one filter.
 */
describe('GET /api/events/search with every filter combined', () => {
  let prisma: PrismaClient;
  let app: Express;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    const clock: Clock = { now: () => NOW };
    app = createTestApp(prisma, { clock });
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** GET /api/events/search with a raw query string (as typed in a URL) and a USER token. */
  function search(query: string, authorization: string = bearerTokenFor(Role.USER)) {
    return request(app).get(`/api/events/search?${query}`).set('Authorization', authorization);
  }

  /** The listed codes, or undefined if the body has no events list (so assertions report it). */
  function codesOf(body: unknown): string[] | undefined {
    return (body as Partial<ListBody>).events?.map((event) => event.eventCode);
  }

  /** Inserts an event that matches ALL_FILTERS, with the given fields changed. */
  async function store(
    eventCode: string,
    changes: {
      name?: string;
      venue?: string;
      category?: Category;
      dateTime?: Date;
      price?: string;
    },
  ): Promise<void> {
    await makeEvent(prisma, {
      eventCode,
      name: changes.name ?? 'Rock Night',
      venue: changes.venue ?? 'City Arena',
      category: changes.category ?? Category.CONCERT,
      dateTime: changes.dateTime ?? at(15),
      ticketPrice: new Prisma.Decimal(changes.price ?? '25.00'),
    });
  }

  async function storeMatchesAndNearMisses(): Promise<void> {
    // Inserted latest first, so the expected order proves the sort.
    await store('MATCH-LATE', {
      name: 'ROCK Legends',
      venue: 'Arena North',
      dateTime: at(20),
      price: '49.99',
    });
    await store('MATCH-EARLY', { dateTime: at(10), price: '19.99' });
    await store('MISS-NAME', { name: 'Jazz Night' });
    await store('MISS-VENUE', { venue: 'Blue Hall' });
    await store('MISS-CATEGORY', { category: Category.SPORTS });
    await store('MISS-BEFORE-FROM', { dateTime: new Date(at(10).getTime() - SECOND_MS) });
    await store('MISS-AFTER-TO', { dateTime: new Date(at(20).getTime() + SECOND_MS) });
    await store('MISS-BELOW-MIN', { price: '19.98' });
    await store('MISS-ABOVE-MAX', { price: '50.00' });
  }

  it('returns only the events matching every filter, sorted by dateTime', async () => {
    await storeMatchesAndNearMisses();

    const response = await search(ALL_FILTERS);

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['MATCH-EARLY', 'MATCH-LATE']);
  });

  it('excludes past events that match every filter when from is in the past', async () => {
    await store('MISS-AT-NOW', { dateTime: new Date(NOW) });
    await store('MISS-PAST', { dateTime: at(-1) });
    await store('MATCH', { dateTime: at(1) });

    const response = await search(
      ALL_FILTERS.replace(/from=[^&]+/, `from=${at(-5).toISOString()}`),
    );

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['MATCH']);
  });

  it('returns 200 with an empty list when no event matches all filters', async () => {
    await storeMatchesAndNearMisses();

    const response = await search(ALL_FILTERS.replace('category=CONCERT', 'category=THEATRE'));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it('returns one detail per bad param when every filter is invalid at once', async () => {
    const query = [
      'name=',
      `venue=${'a'.repeat(201)}`,
      'category=concert',
      'from=2030-07-01',
      'to=tomorrow',
      'minPrice=-1',
      'maxPrice=1e3',
    ].join('&');

    const response = await search(query);

    expect(response.status).toBe(400);
    const body = response.body as ErrorBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    const dateTimeFormat =
      'must be an ISO 8601 date-time with seconds and a time zone offset, e.g. 2027-03-01T19:30:00Z';
    const priceFormat = 'must be a decimal number with at most 2 decimal places, e.g. 19.99';
    expect(body.error.details).toEqual([
      { path: 'name', message: 'Name must not be empty' },
      { path: 'venue', message: 'Venue must be at most 200 characters' },
      {
        path: 'category',
        message: 'Category must be one of: CONCERT, CONFERENCE, SPORTS, THEATRE',
      },
      { path: 'from', message: `From ${dateTimeFormat}` },
      { path: 'to', message: `To ${dateTimeFormat}` },
      { path: 'minPrice', message: `Min price ${priceFormat}` },
      { path: 'maxPrice', message: `Max price ${priceFormat}` },
    ]);
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
    ['an expired token', bearerTokenFor(Role.USER, undefined, pastClock)],
  ])(
    'returns 401 UNAUTHORIZED for %s, with valid or invalid filters',
    async (_case, authorization) => {
      for (const query of [ALL_FILTERS, 'name=&category=concert&minPrice=20&maxPrice=10']) {
        const response = await request(app)
          .get(`/api/events/search?${query}`)
          .set(authorization === undefined ? {} : { Authorization: authorization });

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
          error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
        });
      }
    },
  );
});
