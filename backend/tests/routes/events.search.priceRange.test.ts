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
const MINUTE_MS = 60 * 1000;

const PARAMS = [
  ['minPrice', 'Min price'],
  ['maxPrice', 'Max price'],
] as const;

function formatDetail(path: string, label: string) {
  return {
    path,
    message: `${label} must be a decimal number with at most 2 decimal places, e.g. 19.99`,
  };
}

const MIN_ABOVE_MAX = {
  path: 'minPrice',
  message: 'Min price must not be greater than Max price',
};

interface ListBody {
  events: { eventCode: string }[];
}

interface ErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

describe('GET /api/events/search by price range', () => {
  let prisma: PrismaClient;
  let app: Express;
  let minutes = 0;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    const clock: Clock = { now: () => NOW };
    app = createTestApp(prisma, { clock });
  });

  beforeEach(async () => {
    await resetDb(prisma);
    minutes = 0;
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

  /** Inserts an upcoming event; each call is one minute later, so results keep insertion order. */
  async function store(
    eventCode: string,
    price: string,
    category: Category = Category.CONCERT,
  ): Promise<void> {
    minutes += 1;
    await makeEvent(prisma, {
      eventCode,
      category,
      ticketPrice: new Prisma.Decimal(price),
      dateTime: new Date(NOW.getTime() + minutes * MINUTE_MS),
    });
  }

  describe('matching', () => {
    beforeEach(async () => {
      await makeEvent(prisma, {
        eventCode: 'PAST',
        ticketPrice: new Prisma.Decimal('25.00'),
        dateTime: new Date(NOW.getTime() - MINUTE_MS),
      });
      await store('FREE', '0');
      await store('BELOW-MIN', '19.98');
      await store('AT-MIN', '19.99');
      await store('INSIDE-SPORTS', '25.00', Category.SPORTS);
      await store('AT-MAX', '49.99');
      await store('ABOVE-MAX', '50.00');
    });

    it.each([
      [
        'both bounds, inclusive',
        'minPrice=19.99&maxPrice=49.99',
        ['AT-MIN', 'INSIDE-SPORTS', 'AT-MAX'],
      ],
      ['minPrice alone', 'minPrice=19.99', ['AT-MIN', 'INSIDE-SPORTS', 'AT-MAX', 'ABOVE-MAX']],
      ['maxPrice alone', 'maxPrice=19.99', ['FREE', 'BELOW-MIN', 'AT-MIN']],
      ['minPrice equal to maxPrice', 'minPrice=19.99&maxPrice=19.99', ['AT-MIN']],
      ['maxPrice 0 (free events)', 'maxPrice=0', ['FREE']],
      [
        'minPrice 0 (everything upcoming)',
        'minPrice=0',
        ['FREE', 'BELOW-MIN', 'AT-MIN', 'INSIDE-SPORTS', 'AT-MAX', 'ABOVE-MAX'],
      ],
      ['one decimal place', 'minPrice=19.9&maxPrice=19.98', ['BELOW-MIN']],
      ['the largest allowed value', 'minPrice=50&maxPrice=99999999.99', ['ABOVE-MAX']],
    ])('%s', async (_case, query, expected) => {
      const response = await search(query);

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(expected);
    });

    it('combines the price range with category (AND)', async () => {
      await store('SPORTS-PRICEY', '99.00', Category.SPORTS);

      const response = await search('minPrice=0&maxPrice=30&category=SPORTS');

      expect(response.status).toBe(200);
      expect(codesOf(response.body)).toEqual(['INSIDE-SPORTS']);
    });

    it('returns 200 with an empty list when no price is in the range', async () => {
      const response = await search('minPrice=60&maxPrice=70');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ events: [] });
    });
  });

  describe('validation', () => {
    it.each([
      ['NaN', 'NaN'],
      ['exponent notation', '1e3'],
      ['a negative number', '-5'],
      ['a leading plus (URL-encoded)', '%2B5'],
      ['hexadecimal', '0x10'],
      ['three decimal places', '19.999'],
      ['a bare decimal point', '19.'],
      ['no integer part', '.5'],
      ['spaces', '%205'],
      ['an empty value', ''],
    ])('returns 400 for %s in minPrice or maxPrice', async (_case, value) => {
      for (const [param, label] of PARAMS) {
        const response = await search(`${param}=${value}`);

        expect(response.status).toBe(400);
        const body = response.body as ErrorBody;
        expect(body.error.code).toBe('VALIDATION_ERROR');
        expect(body.error.details).toEqual([formatDetail(param, label)]);
      }
    });

    it.each(PARAMS)('returns 400 for %s of 100000000 or more', async (param, label) => {
      const response = await search(`${param}=100000000`);

      expect(response.status).toBe(400);
      expect((response.body as ErrorBody).error.details).toEqual([
        { path: param, message: `${label} must be less than 100000000` },
      ]);
    });

    it.each(PARAMS)('returns 400 for a repeated %s', async (param, label) => {
      const response = await search(`${param}=1&${param}=2`);

      expect(response.status).toBe(400);
      expect((response.body as ErrorBody).error.details).toEqual([
        { path: param, message: `${label} must be given only once` },
      ]);
    });

    it('returns 400 with one detail on minPrice when minPrice is greater than maxPrice', async () => {
      const response = await search('minPrice=20.00&maxPrice=19.99');

      expect(response.status).toBe(400);
      const body = response.body as ErrorBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details).toEqual([MIN_ABOVE_MAX]);
    });

    describe('when either bound is itself invalid, the min > max check does not fire', () => {
      it.each([
        [
          'minPrice invalid, maxPrice valid',
          'minPrice=abc&maxPrice=10',
          [formatDetail('minPrice', 'Min price')],
        ],
        [
          'minPrice valid, maxPrice invalid',
          'minPrice=10&maxPrice=-5',
          [formatDetail('maxPrice', 'Max price')],
        ],
        [
          'both invalid',
          'minPrice=9.999&maxPrice=1e3',
          [formatDetail('minPrice', 'Min price'), formatDetail('maxPrice', 'Max price')],
        ],
        [
          'minPrice empty, maxPrice valid',
          'minPrice=&maxPrice=10',
          [formatDetail('minPrice', 'Min price')],
        ],
        [
          'minPrice over the limit, maxPrice valid',
          'minPrice=100000000&maxPrice=10',
          [{ path: 'minPrice', message: 'Min price must be less than 100000000' }],
        ],
        [
          'minPrice repeated, maxPrice valid',
          'minPrice=50&minPrice=60&maxPrice=10',
          [{ path: 'minPrice', message: 'Min price must be given only once' }],
        ],
        [
          'minPrice valid, maxPrice repeated',
          'minPrice=50&maxPrice=1&maxPrice=2',
          [{ path: 'maxPrice', message: 'Max price must be given only once' }],
        ],
      ])('%s -> one detail per bad param only', async (_case, query, details) => {
        const response = await search(query);

        expect(response.status).toBe(400);
        const body = response.body as ErrorBody;
        expect(body.error.code).toBe('VALIDATION_ERROR');
        expect(body.error.details).toEqual(details);
      });
    });
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
  ])(
    'returns 401 UNAUTHORIZED for %s, even with an invalid range',
    async (_case, authorization) => {
      for (const query of ['minPrice=10', 'minPrice=20&maxPrice=10', 'maxPrice=abc']) {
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
