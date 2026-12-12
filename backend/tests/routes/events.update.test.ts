import request from 'supertest';
import type { Express } from 'express';
import type { Response } from 'supertest';
import { Prisma } from '../../src/generated/prisma/client';
import type { Event, PrismaClient } from '../../src/generated/prisma/client';
import { Category, Role } from '../../src/generated/prisma/enums';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';

const DAY_MS = 24 * 60 * 60 * 1000;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/** A whole-second instant `days` from now. */
function daysFromNow(days: number): Date {
  return new Date(Math.floor((Date.now() + days * DAY_MS) / 1000) * 1000);
}

interface ErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

describe('PUT /api/events/:id', () => {
  let prisma: PrismaClient;
  let app: Express;
  let original: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    original = await makeEvent(prisma, {
      eventCode: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: Category.CONCERT,
      dateTime: daysFromNow(30),
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 200,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function putEvent(id: string, body: unknown) {
    return request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', bearerTokenFor(Role.ADMIN))
      .send(body as object);
  }

  function storedRow() {
    return prisma.event.findUniqueOrThrow({ where: { id: original.id } });
  }

  /** Asserts the stored row is exactly as it was before the request. */
  async function expectUnchanged() {
    expect(await storedRow()).toEqual(original);
  }

  /** Asserts a 400 VALIDATION_ERROR with exactly one detail for `path`, and no change. */
  async function expectFieldError(response: Response, path: string, message?: string) {
    expect(response.status).toBe(400);
    const body = response.body as ErrorBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details).toEqual([
      { path, message: message ?? (expect.any(String) as string) },
    ]);
    await expectUnchanged();
  }

  describe('success', () => {
    it('returns 200 with the updated event, serialised like POST', async () => {
      const response = await putEvent(original.id, {
        name: 'Rock Night II',
        category: 'SPORTS',
        ticketPrice: 19.99,
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        event: {
          id: original.id,
          eventCode: 'ROCK-2027',
          name: 'Rock Night II',
          venue: 'City Arena',
          category: 'SPORTS',
          dateTime: original.dateTime.toISOString(),
          ticketPrice: 19.99,
          seatsAvailable: 200,
          createdAt: original.createdAt.toISOString(),
          updatedAt: expect.any(String) as string,
        },
      });
    });

    it('changes only the sent fields in the database and moves updatedAt forward', async () => {
      const newDateTime = daysFromNow(60);

      await putEvent(original.id, { venue: 'Main Stadium', dateTime: newDateTime.toISOString() });

      const stored = await storedRow();
      expect(stored).toEqual({
        ...original,
        venue: 'Main Stadium',
        dateTime: newDateTime,
        updatedAt: stored.updatedAt,
      });
      expect(stored.updatedAt.getTime()).toBeGreaterThan(original.updatedAt.getTime());
    });

    it('normalises a new eventCode', async () => {
      const response = await putEvent(original.id, { eventCode: '  jazz-2027 ' });

      expect(response.status).toBe(200);
      expect((await storedRow()).eventCode).toBe('JAZZ-2027');
    });

    it('stores a new ticketPrice exactly', async () => {
      await putEvent(original.id, { ticketPrice: 0.1 });

      expect((await storedRow()).ticketPrice.toFixed(2)).toBe('0.10');
    });

    it('strips seatsAvailable: the other field is updated, the seats are not', async () => {
      const response = await putEvent(original.id, { name: 'Renamed', seatsAvailable: 5 });

      expect(response.status).toBe(200);
      const stored = await storedRow();
      expect(stored.name).toBe('Renamed');
      expect(stored.seatsAvailable).toBe(200);
    });

    it('ignores a client-sent id and createdAt', async () => {
      await putEvent(original.id, {
        name: 'Renamed',
        id: UNKNOWN_ID,
        createdAt: '2000-01-01T00:00:00.000Z',
      });

      const stored = await storedRow();
      expect(stored.name).toBe('Renamed');
      expect(stored.createdAt).toEqual(original.createdAt);
    });
  });

  describe('unknown or malformed id', () => {
    it('returns 404 NOT_FOUND for a well-formed but unknown id', async () => {
      const response = await putEvent(UNKNOWN_ID, { name: 'Anything' });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Event not found' } });
      await expectUnchanged();
    });

    it('returns 400 VALIDATION_ERROR on id for a malformed id', async () => {
      await expectFieldError(
        await putEvent('not-a-uuid', { name: 'Anything' }),
        'id',
        'Event id must be a valid UUID',
      );
    });

    it('checks the id before the body: malformed id and invalid body report only the id', async () => {
      await expectFieldError(
        await putEvent('not-a-uuid', {}),
        'id',
        'Event id must be a valid UUID',
      );
    });
  });

  describe('invalid body', () => {
    const atLeastOne = 'At least one field is required';

    it.each([
      ['an empty object', {}],
      ['only unknown fields', { foo: 'bar' }],
      ['only seatsAvailable', { seatsAvailable: 5 }],
    ])('rejects %s with "%s"', async (_case, body) => {
      await expectFieldError(await putEvent(original.id, body), 'body', atLeastOne);
    });

    it('rejects a body that is not a JSON object', async () => {
      await expectFieldError(
        await putEvent(original.id, []),
        'body',
        'Request body must be a JSON object',
      );
    });

    it.each([
      ['eventCode', '   ', 'Event code is required'],
      ['eventCode', 'C'.repeat(51), 'Event code must be at most 50 characters'],
      ['name', 'N'.repeat(201), 'Name must be at most 200 characters'],
      ['venue', 42, 'Venue must be a string'],
      ['category', 'concert', 'Category must be one of: CONCERT, CONFERENCE, SPORTS, THEATRE'],
      [
        'dateTime',
        '2099-03-01',
        'Date and time must be an ISO 8601 date-time with seconds and a time zone offset, e.g. 2027-03-01T19:30:00Z',
      ],
      ['ticketPrice', 19.999, 'Ticket price must have at most 2 decimal places'],
      ['ticketPrice', '19.99', 'Ticket price must be a number'],
      ['name', null, 'Name must be a string'],
    ])('rejects %s = %p', async (field, value, message) => {
      await expectFieldError(await putEvent(original.id, { [field]: value }), field, message);
    });

    it('rejects a dateTime in the past with the EventService message', async () => {
      await expectFieldError(
        await putEvent(original.id, { dateTime: daysFromNow(-1).toISOString() }),
        'dateTime',
        'Event date and time must be in the future',
      );
    });

    it('never echoes the submitted values in the error details', async () => {
      const response = await putEvent(original.id, {
        name: 'SECRET-NAME-'.padEnd(210, 'X'),
        category: 'SECRET-CATEGORY',
        ticketPrice: 12.345,
      });

      expect(response.status).toBe(400);
      expect(response.text).not.toContain('SECRET');
      expect(response.text).not.toContain('12.345');
      await expectUnchanged();
    });
  });
});
