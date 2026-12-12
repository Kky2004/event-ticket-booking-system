import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A whole-second instant `days` from now. */
function daysFromNow(days: number): Date {
  return new Date(Math.floor((Date.now() + days * DAY_MS) / 1000) * 1000);
}

interface ListBody {
  events: { eventCode: string }[];
}

interface ErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

describe('GET /api/events/search by name and venue', () => {
  let prisma: PrismaClient;
  let app: Express;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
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

  async function storeSample(): Promise<void> {
    await makeEvent(prisma, {
      eventCode: 'ROCK-ARENA',
      name: 'Rock Night',
      venue: 'City Arena',
      dateTime: daysFromNow(1),
    });
    await makeEvent(prisma, {
      eventCode: 'ROCK-HALL',
      name: 'Classic Rock Legends',
      venue: 'Blue Hall',
      dateTime: daysFromNow(2),
    });
    await makeEvent(prisma, {
      eventCode: 'JAZZ-ARENA',
      name: 'Jazz Evening',
      venue: 'Arena North',
      dateTime: daysFromNow(3),
    });
    await makeEvent(prisma, {
      eventCode: 'ROCK-PAST',
      name: 'Rock Yesterday',
      venue: 'City Arena',
      dateTime: daysFromNow(-1),
    });
  }

  describe('matching', () => {
    beforeEach(storeSample);

    it('matches part of the name, ignoring case (upcoming only, sorted)', async () => {
      const response = await search('name=rOcK');

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['ROCK-ARENA', 'ROCK-HALL']);
    });

    it('matches part of the venue, ignoring case', async () => {
      const response = await search('venue=ARENA');

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['ROCK-ARENA', 'JAZZ-ARENA']);
    });

    it('requires both to match when name and venue are given', async () => {
      const response = await search('name=rock&venue=arena');

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['ROCK-ARENA']);
    });

    it('returns 200 with an empty list when nothing matches', async () => {
      const response = await search('name=opera');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ events: [] });
    });

    it('trims the search text', async () => {
      const response = await search('name=%20%20night%20');

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['ROCK-ARENA']);
    });

    it('ignores unknown query parameters', async () => {
      const response = await search('name=jazz&colour=blue');

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['JAZZ-ARENA']);
    });
  });

  it('matches % and _ literally, not as wildcards', async () => {
    await makeEvent(prisma, { eventCode: 'PERCENT', name: '100% Rock' });
    await makeEvent(prisma, { eventCode: 'ZEROS', name: '1000 Rock' });
    await makeEvent(prisma, { eventCode: 'UNDERSCORE', name: 'A_B Live' });
    await makeEvent(prisma, { eventCode: 'LETTER-X', name: 'AXB Live' });

    const percent = await search('name=0%25');
    const underscore = await search('name=a_b');

    expect(codesOf(percent.body)).toEqual(['PERCENT']);
    expect(codesOf(underscore.body)).toEqual(['UNDERSCORE']);
  });

  it('accepts a value of exactly 200 characters', async () => {
    const response = await search(`venue=${'a'.repeat(200)}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  describe('validation', () => {
    it.each([
      ['an empty name', 'name=', 'name', 'Name must not be empty'],
      ['a whitespace-only name', 'name=%20%20%20', 'name', 'Name must not be empty'],
      ['an empty venue', 'venue=', 'venue', 'Venue must not be empty'],
      [
        'a name over 200 characters',
        `name=${'a'.repeat(201)}`,
        'name',
        'Name must be at most 200 characters',
      ],
      [
        'a venue over 200 characters',
        `venue=${'a'.repeat(201)}`,
        'venue',
        'Venue must be at most 200 characters',
      ],
      ['a repeated name', 'name=a&name=b', 'name', 'Name must be given only once'],
      ['a repeated venue', 'venue=a&venue=b', 'venue', 'Venue must be given only once'],
    ])('returns 400 VALIDATION_ERROR for %s', async (_case, query, path, message) => {
      const response = await search(query);

      expect(response.status).toBe(400);
      const body = response.body as ErrorBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details).toEqual([{ path, message }]);
    });
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
  ])(
    'returns 401 UNAUTHORIZED for %s, before validating the query',
    async (_case, authorization) => {
      for (const query of ['name=rock', 'name=']) {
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
