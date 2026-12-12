import request from 'supertest';
import type { Express } from 'express';
import type { Response } from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';

const DAY_MS = 24 * 60 * 60 * 1000;
const futureIso = new Date(Math.floor((Date.now() + 30 * DAY_MS) / 1000) * 1000).toISOString();

const validBody = {
  eventCode: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  dateTime: futureIso,
  ticketPrice: 49.99,
  seatsAvailable: 200,
};

interface ErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

describe('POST /api/events validation', () => {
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

  function adminRequest() {
    return request(app).post('/api/events').set('Authorization', bearerTokenFor(Role.ADMIN));
  }

  function postEvent(body: unknown) {
    return adminRequest().send(body as object);
  }

  function withField(field: string, value: unknown): Record<string, unknown> {
    return { ...validBody, [field]: value };
  }

  function without(field: string): Record<string, unknown> {
    return Object.fromEntries(Object.entries(validBody).filter(([key]) => key !== field));
  }

  /** Asserts a 400 VALIDATION_ERROR whose details are exactly one entry for `path`, and no row. */
  async function expectFieldError(response: Response, path: string, message?: string) {
    expect(response.status).toBe(400);
    const body = response.body as ErrorBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Invalid request body');
    expect(body.error.details).toEqual([
      { path, message: message ?? (expect.any(String) as string) },
    ]);
    expect(await prisma.event.count()).toBe(0);
  }

  describe('required fields', () => {
    it.each([
      ['eventCode', 'Event code is required'],
      ['name', 'Name is required'],
      ['venue', 'Venue is required'],
      ['category', 'Category is required'],
      ['dateTime', 'Date and time is required'],
      ['ticketPrice', 'Ticket price is required'],
      ['seatsAvailable', 'Seats available is required'],
    ])('rejects a missing %s', async (field, message) => {
      await expectFieldError(await postEvent(without(field)), field, message);
    });
  });

  describe('eventCode, name and venue', () => {
    it.each([
      ['eventCode', 'Event code'],
      ['name', 'Name'],
      ['venue', 'Venue'],
    ])('rejects %s that is empty after trimming', async (field, label) => {
      await expectFieldError(
        await postEvent(withField(field, '   ')),
        field,
        `${label} is required`,
      );
    });

    it.each([
      ['eventCode', 'Event code'],
      ['name', 'Name'],
      ['venue', 'Venue'],
    ])('rejects %s that is not a string', async (field, label) => {
      await expectFieldError(
        await postEvent(withField(field, 42)),
        field,
        `${label} must be a string`,
      );
    });

    it.each([
      ['eventCode', 'Event code', 50],
      ['name', 'Name', 200],
      ['venue', 'Venue', 200],
    ])('rejects %s longer than its maximum after trimming', async (field, label, max) => {
      await expectFieldError(
        await postEvent(withField(field, 'A'.repeat(max + 1))),
        field,
        `${label} must be at most ${String(max)} characters`,
      );
    });

    it('measures the maximum lengths on the trimmed values', async () => {
      const response = await postEvent({
        ...validBody,
        eventCode: `  ${'C'.repeat(50)}  `,
        name: `  ${'N'.repeat(200)}  `,
        venue: `  ${'V'.repeat(200)}  `,
      });

      expect(response.status).toBe(201);
      const stored = await prisma.event.findFirst();
      expect(stored?.eventCode).toBe('C'.repeat(50));
      expect(stored?.name).toBe('N'.repeat(200));
      expect(stored?.venue).toBe('V'.repeat(200));
    });
  });

  describe('category', () => {
    const allowedMessage = 'Category must be one of: CONCERT, CONFERENCE, SPORTS, THEATRE';

    it.each([['concert'], ['OPERA'], [7]])(
      'rejects %p and lists the allowed values',
      async (value) => {
        await expectFieldError(
          await postEvent(withField('category', value)),
          'category',
          allowedMessage,
        );
      },
    );

    it.each([['CONCERT'], ['CONFERENCE'], ['SPORTS'], ['THEATRE']])('accepts %s', async (value) => {
      const response = await postEvent(withField('category', value));

      expect(response.status).toBe(201);
    });
  });

  describe('dateTime', () => {
    const formatMessage =
      'Date and time must be an ISO 8601 date-time with seconds and a time zone offset, e.g. 2027-03-01T19:30:00Z';

    it.each([
      ['a date without a time', '2099-03-01'],
      ['a date-time without an offset', '2099-03-01T19:30:00'],
      ['an impossible calendar date', '2099-02-30T19:30:00Z'],
      ['free text', 'next friday'],
    ])('rejects %s', async (_case, value) => {
      await expectFieldError(
        await postEvent(withField('dateTime', value)),
        'dateTime',
        formatMessage,
      );
    });

    it('rejects a non-string dateTime', async () => {
      await expectFieldError(
        await postEvent(withField('dateTime', Date.now())),
        'dateTime',
        'Date and time must be a string',
      );
    });

    it('accepts a +hh:mm offset and stores the same instant', async () => {
      const response = await postEvent(withField('dateTime', '2099-03-01T19:30:00+05:30'));

      expect(response.status).toBe(201);
      const stored = await prisma.event.findFirst();
      expect(stored?.dateTime.toISOString()).toBe('2099-03-01T14:00:00.000Z');
    });
  });

  describe('ticketPrice', () => {
    it.each([
      [0, '0.00'],
      [0.1, '0.10'],
      [19.99, '19.99'],
      [99999999.99, '99999999.99'],
    ])('accepts %p and stores exactly %s', async (price, stored) => {
      const response = await postEvent(withField('ticketPrice', price));

      expect(response.status).toBe(201);
      const event = await prisma.event.findFirst();
      expect(event?.ticketPrice.toFixed(2)).toBe(stored);
    });

    it.each([
      [19.999, 'Ticket price must have at most 2 decimal places'],
      [1e-7, 'Ticket price must have at most 2 decimal places'],
      [-1, 'Ticket price must not be negative'],
      [100000000, 'Ticket price must be less than 100000000'],
      [1e21, 'Ticket price must be less than 100000000'],
    ])('rejects %p', async (price, message) => {
      await expectFieldError(
        await postEvent(withField('ticketPrice', price)),
        'ticketPrice',
        message,
      );
    });

    it.each([['19.99'], [null], [true]])('rejects the non-number %p', async (price) => {
      await expectFieldError(
        await postEvent(withField('ticketPrice', price)),
        'ticketPrice',
        'Ticket price must be a number',
      );
    });
  });

  describe('seatsAvailable', () => {
    it.each([
      [2147483648, 'Seats available must be at most 2147483647'],
      [1.5, 'Seats available must be a whole number'],
      [-1, 'Seats available must not be negative'],
      ['10', 'Seats available must be a number'],
    ])('rejects %p', async (seats, message) => {
      await expectFieldError(
        await postEvent(withField('seatsAvailable', seats)),
        'seatsAvailable',
        message,
      );
    });

    it.each([[0], [2147483647]])('accepts %p', async (seats) => {
      const response = await postEvent(withField('seatsAvailable', seats));

      expect(response.status).toBe(201);
      expect((await prisma.event.findFirst())?.seatsAvailable).toBe(seats);
    });
  });

  describe('unknown fields', () => {
    it('ignores a client-sent id and createdAt and uses the server values', async () => {
      const clientId = '00000000-0000-4000-8000-000000000000';
      const response = await postEvent({
        ...validBody,
        id: clientId,
        createdAt: '2000-01-01T00:00:00.000Z',
      });

      expect(response.status).toBe(201);
      const stored = await prisma.event.findFirst();
      expect(stored?.id).not.toBe(clientId);
      expect(stored?.createdAt.getUTCFullYear()).not.toBe(2000);
    });
  });

  describe('body shape', () => {
    const notAnObject = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: [{ path: 'body', message: 'Request body must be a JSON object' }],
      },
    };
    const invalidJson = {
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' },
    };

    it('rejects an array body', async () => {
      const response = await postEvent([]);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(notAnObject);
      expect(await prisma.event.count()).toBe(0);
    });

    it('rejects a request with no body', async () => {
      const response = await adminRequest();

      expect(response.status).toBe(400);
      expect(response.body).toEqual(notAnObject);
      expect(await prisma.event.count()).toBe(0);
    });

    // express.json() in strict mode only accepts objects and arrays at the top level, so
    // these never reach the schema and are reported as invalid JSON.
    it.each([
      ['null', 'null'],
      ['a JSON string', '"rock night"'],
    ])('rejects %s as INVALID_JSON', async (_case, raw) => {
      const response = await adminRequest().set('Content-Type', 'application/json').send(raw);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidJson);
      expect(await prisma.event.count()).toBe(0);
    });
  });

  describe('error details', () => {
    it('lists every failing field with path and message only, never the submitted values', async () => {
      const response = await postEvent({
        eventCode: 'SECRET-CODE-'.padEnd(60, 'X'),
        name: 'SECRET-NAME-'.padEnd(210, 'X'),
        venue: 'City Arena',
        category: 'SECRET-CATEGORY',
        dateTime: 'SECRET-DATE',
        ticketPrice: 12.345,
        seatsAvailable: 1.5,
      });

      expect(response.status).toBe(400);
      const details = (response.body as ErrorBody).error.details ?? [];
      expect(details.map((detail) => detail.path).sort()).toEqual([
        'category',
        'dateTime',
        'eventCode',
        'name',
        'seatsAvailable',
        'ticketPrice',
      ]);
      for (const detail of details) {
        expect(Object.keys(detail).sort()).toEqual(['message', 'path']);
      }
      expect(response.text).not.toContain('SECRET');
      expect(response.text).not.toContain('12.345');
      expect(await prisma.event.count()).toBe(0);
    });
  });
});
