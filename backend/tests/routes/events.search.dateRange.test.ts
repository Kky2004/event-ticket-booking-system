import request from 'supertest';
import type { Express } from 'express';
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

/** NOW plus `hours` (negative for the past). */
function at(hours: number): Date {
  return new Date(NOW.getTime() + hours * HOUR_MS);
}

/** `at(hours)` as an ISO string, as a client would send it. */
function iso(hours: number): string {
  return at(hours).toISOString();
}

function formatMessage(label: string): string {
  return `${label} must be an ISO 8601 date-time with seconds and a time zone offset, e.g. 2027-03-01T19:30:00Z`;
}

interface ListBody {
  events: { eventCode: string }[];
}

interface ErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

/**
 * An event is returned only if dateTime > NOW (the upcoming rule, strict) AND
 * from <= dateTime <= to (inclusive); a `from` in the past never brings back past events.
 */
describe('GET /api/events/search by date range', () => {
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

  describe('matching', () => {
    beforeEach(async () => {
      await makeEvent(prisma, { eventCode: 'PAST', dateTime: at(-2) });
      await makeEvent(prisma, {
        eventCode: 'BEFORE-FROM',
        dateTime: new Date(at(10).getTime() - SECOND_MS),
      });
      await makeEvent(prisma, { eventCode: 'AT-FROM', dateTime: at(10) });
      await makeEvent(prisma, {
        eventCode: 'INSIDE-SPORTS',
        dateTime: at(15),
        category: Category.SPORTS,
      });
      await makeEvent(prisma, { eventCode: 'AT-TO', dateTime: at(20) });
      await makeEvent(prisma, {
        eventCode: 'AFTER-TO',
        dateTime: new Date(at(20).getTime() + SECOND_MS),
      });
    });

    it('includes events exactly at from and at to, excludes those just outside', async () => {
      const response = await search(`from=${iso(10)}&to=${iso(20)}`);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['AT-FROM', 'INSIDE-SPORTS', 'AT-TO']);
    });

    it('applies from alone', async () => {
      const response = await search(`from=${iso(15)}`);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['INSIDE-SPORTS', 'AT-TO', 'AFTER-TO']);
    });

    it('applies to alone, still upcoming only', async () => {
      const response = await search(`to=${iso(10)}`);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['BEFORE-FROM', 'AT-FROM']);
    });

    it('accepts from equal to to and matches events at exactly that instant', async () => {
      const response = await search(`from=${iso(15)}&to=${iso(15)}`);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['INSIDE-SPORTS']);
    });

    it('does not bring back past events when from is in the past', async () => {
      const response = await search(`from=${iso(-5)}&to=${iso(10)}`);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['BEFORE-FROM', 'AT-FROM']);
    });

    it('combines the range with category (AND)', async () => {
      await makeEvent(prisma, {
        eventCode: 'SPORTS-LATE',
        dateTime: at(30),
        category: Category.SPORTS,
      });
      const response = await search(`from=${iso(10)}&to=${iso(20)}&category=SPORTS`);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['INSIDE-SPORTS']);
    });

    it('accepts a +hh:mm offset (sent URL-encoded) as the same instant', async () => {
      // NOW + 10h is 2030-06-15T22:00Z, i.e. 2030-06-16T03:30+05:30.
      const response = await search(
        'from=2030-06-16T03:30:00%2B05:30&to=2030-06-16T03:30:00%2B05:30',
      );

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['AT-FROM']);
    });

    it('returns 200 with an empty list when nothing is in the range', async () => {
      const response = await search(`from=${iso(30)}&to=${iso(40)}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ events: [] });
    });
  });

  describe('validation', () => {
    it.each([
      ['a date without a time', '2030-07-01'],
      ['a date-time without an offset', '2030-07-01T19:30:00'],
      ['free text', 'tomorrow'],
      ['an empty value', ''],
    ])('returns 400 for %s in from or to', async (_case, value) => {
      for (const [param, label] of [
        ['from', 'From'],
        ['to', 'To'],
      ] as const) {
        const response = await search(`${param}=${value}`);

        expect(response.status).toBe(400);
        const body = response.body as ErrorBody;
        expect(body.error.code).toBe('VALIDATION_ERROR');
        expect(body.error.details).toEqual([{ path: param, message: formatMessage(label) }]);
      }
    });

    it.each([
      ['from', 'From'],
      ['to', 'To'],
    ])('returns 400 for a repeated %s', async (param, label) => {
      const response = await search(`${param}=${iso(1)}&${param}=${iso(2)}`);

      expect(response.status).toBe(400);
      expect((response.body as ErrorBody).error.details).toEqual([
        { path: param, message: `${label} must be given only once` },
      ]);
    });

    describe('when from or to is itself invalid, the from > to check does not fire', () => {
      const badFormat = (label: string) => ({
        path: label.toLowerCase(),
        message: formatMessage(label),
      });
      const givenOnce = (label: string) => ({
        path: label.toLowerCase(),
        message: `${label} must be given only once`,
      });

      it.each([
        ['from invalid, to valid', `from=tomorrow&to=${iso(10)}`, [badFormat('From')]],
        ['from valid, to invalid', `from=${iso(10)}&to=2030-07-01`, [badFormat('To')]],
        ['both invalid', 'from=tomorrow&to=2030-07-01', [badFormat('From'), badFormat('To')]],
        ['from empty, to valid', `from=&to=${iso(10)}`, [badFormat('From')]],
        ['from valid, to empty', `from=${iso(10)}&to=`, [badFormat('To')]],
        [
          'from repeated, to valid',
          `from=${iso(1)}&from=${iso(2)}&to=${iso(10)}`,
          [givenOnce('From')],
        ],
        ['from valid, to repeated', `from=${iso(20)}&to=${iso(1)}&to=${iso(2)}`, [givenOnce('To')]],
      ])('%s -> one detail per bad param only', async (_case, query, details) => {
        const response = await search(query);

        expect(response.status).toBe(400);
        const body = response.body as ErrorBody;
        expect(body.error.code).toBe('VALIDATION_ERROR');
        expect(body.error.details).toEqual(details);
      });
    });

    it('returns 400 with a detail on from when from is later than to', async () => {
      const response = await search(
        `from=${iso(20)}&to=${new Date(at(20).getTime() - SECOND_MS).toISOString()}`,
      );

      expect(response.status).toBe(400);
      const body = response.body as ErrorBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details).toEqual([
        { path: 'from', message: 'From must not be later than To' },
      ]);
    });
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
  ])(
    'returns 401 UNAUTHORIZED for %s, even with an invalid range',
    async (_case, authorization) => {
      for (const query of [`from=${iso(1)}`, `from=${iso(20)}&to=${iso(10)}`, 'to=2030-07-01']) {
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
