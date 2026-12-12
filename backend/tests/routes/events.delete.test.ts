import request from 'supertest';
import type { Express } from 'express';
import type { Event, PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import type { Clock } from '../../src/lib/clock';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const notFound = { error: { code: 'NOT_FOUND', message: 'Event not found' } };
const unauthorized = {
  error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
};
const forbidden = { error: { code: 'FORBIDDEN', message: 'Admin access required' } };

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

describe('DELETE /api/events/:id', () => {
  let prisma: PrismaClient;
  let app: Express;
  let rock: Event;
  let jazz: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    rock = await makeEvent(prisma, { eventCode: 'ROCK-2027' });
    jazz = await makeEvent(prisma, { eventCode: 'JAZZ-2027' });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function deleteEvent(id: string, authorization: string = bearerTokenFor(Role.ADMIN)) {
    return request(app).delete(`/api/events/${id}`).set('Authorization', authorization);
  }

  /** Both seeded rows are still stored exactly as created. */
  async function expectBothRowsUnchanged() {
    expect(await prisma.event.findUnique({ where: { id: rock.id } })).toEqual(rock);
    expect(await prisma.event.findUnique({ where: { id: jazz.id } })).toEqual(jazz);
  }

  describe('as an admin', () => {
    it('returns 204 with an empty body, removes the row and leaves other events untouched', async () => {
      const response = await deleteEvent(rock.id);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect(await prisma.event.findUnique({ where: { id: rock.id } })).toBeNull();
      expect(await prisma.event.findUnique({ where: { id: jazz.id } })).toEqual(jazz);
    });

    it('returns 404 NOT_FOUND for a second delete of the same event', async () => {
      await deleteEvent(rock.id);

      const response = await deleteEvent(rock.id);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(notFound);
    });

    it('returns 404 NOT_FOUND for an unknown well-formed id', async () => {
      const response = await deleteEvent(UNKNOWN_ID);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(notFound);
      await expectBothRowsUnchanged();
    });

    it('returns 400 VALIDATION_ERROR on id for a malformed id', async () => {
      const response = await deleteEvent('not-a-uuid');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: [{ path: 'id', message: 'Event id must be a valid UUID' }],
        },
      });
      await expectBothRowsUnchanged();
    });
  });

  describe('authentication and authorisation', () => {
    it.each([
      ['no Authorization header', undefined],
      ['a malformed token', 'Bearer not.a.jwt'],
      ['an expired token', bearerTokenFor(Role.ADMIN, undefined, pastClock)],
    ])('returns 401 UNAUTHORIZED for %s and keeps the row', async (_case, authorization) => {
      const response = await request(app)
        .delete(`/api/events/${rock.id}`)
        .set(authorization === undefined ? {} : { Authorization: authorization });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
      await expectBothRowsUnchanged();
    });

    it('returns 403 FORBIDDEN for a USER and keeps the row', async () => {
      const response = await deleteEvent(rock.id, bearerTokenFor(Role.USER));

      expect(response.status).toBe(403);
      expect(response.body).toEqual(forbidden);
      await expectBothRowsUnchanged();
    });

    it('checks authentication first: no token and a malformed id give 401, not 400', async () => {
      const response = await request(app).delete('/api/events/not-a-uuid');

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
    });

    it('checks the role before existence: a USER gets 403 for an unknown id, not 404', async () => {
      const response = await deleteEvent(UNKNOWN_ID, bearerTokenFor(Role.USER));

      expect(response.status).toBe(403);
      expect(response.body).toEqual(forbidden);
    });
  });
});
