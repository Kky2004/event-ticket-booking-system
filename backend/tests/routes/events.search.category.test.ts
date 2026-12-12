import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Category, Role } from '../../src/generated/prisma/enums';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';

const DAY_MS = 24 * 60 * 60 * 1000;
const ALLOWED_MESSAGE = 'Category must be one of: CONCERT, CONFERENCE, SPORTS, THEATRE';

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

describe('GET /api/events/search by category', () => {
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

  describe('matching', () => {
    beforeEach(async () => {
      await makeEvent(prisma, {
        eventCode: 'CONCERT-2',
        category: Category.CONCERT,
        name: 'Jazz Evening',
        dateTime: daysFromNow(2),
      });
      await makeEvent(prisma, {
        eventCode: 'CONCERT-1',
        category: Category.CONCERT,
        name: 'Rock Night',
        dateTime: daysFromNow(1),
      });
      await makeEvent(prisma, {
        eventCode: 'CONCERT-PAST',
        category: Category.CONCERT,
        name: 'Rock Yesterday',
        dateTime: daysFromNow(-1),
      });
      await makeEvent(prisma, {
        eventCode: 'CONFERENCE-1',
        category: Category.CONFERENCE,
        name: 'Rock Industry Summit',
      });
      await makeEvent(prisma, { eventCode: 'SPORTS-1', category: Category.SPORTS });
      await makeEvent(prisma, { eventCode: 'THEATRE-1', category: Category.THEATRE });
    });

    it.each([
      [Category.CONCERT, ['CONCERT-1', 'CONCERT-2']],
      [Category.CONFERENCE, ['CONFERENCE-1']],
      [Category.SPORTS, ['SPORTS-1']],
      [Category.THEATRE, ['THEATRE-1']],
    ])('returns only upcoming %s events, sorted', async (category, expected) => {
      const response = await search(`category=${category}`);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(expected);
    });

    it('combines category with name (AND)', async () => {
      const response = await search('category=CONCERT&name=rock');

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['CONCERT-1']);
    });
  });

  it('returns 200 with an empty list when no event has that category', async () => {
    await makeEvent(prisma, { category: Category.CONCERT });

    const response = await search('category=SPORTS');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it.each([
    ['lowercase', 'category=concert'],
    ['mixed case', 'category=Concert'],
    ['an unknown category', 'category=OPERA'],
    ['an empty value', 'category='],
    ['surrounding spaces', 'category=%20CONCERT%20'],
    ['a repeated parameter', 'category=CONCERT&category=SPORTS'],
  ])('returns 400 VALIDATION_ERROR listing the allowed values for %s', async (_case, query) => {
    const response = await search(query);

    expect(response.status).toBe(400);
    const body = response.body as ErrorBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Invalid request');
    expect(body.error.details).toEqual([{ path: 'category', message: ALLOWED_MESSAGE }]);
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
  ])(
    'returns 401 UNAUTHORIZED for %s, even with an invalid category',
    async (_case, authorization) => {
      for (const query of ['category=CONCERT', 'category=opera']) {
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
