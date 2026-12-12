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

const unauthorized = {
  error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
};
const forbidden = { error: { code: 'FORBIDDEN', message: 'Admin access required' } };

/** Issues tokens as of 2020, so any token it signs expired long ago. */
const pastClock: Clock = { now: () => new Date('2020-01-01T00:00:00.000Z') };

describe('PUT /api/events/:id authentication and authorisation', () => {
  const validBody = { name: 'Renamed', venue: 'Elsewhere' };
  let prisma: PrismaClient;
  let app: Express;
  let original: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    original = await makeEvent(prisma, { eventCode: 'ROCK-2027', name: 'Rock Night' });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function putEvent(id: string, authorization: string | undefined, body: object = validBody) {
    return request(app)
      .put(`/api/events/${id}`)
      .set(authorization === undefined ? {} : { Authorization: authorization })
      .send(body);
  }

  /** The row, updatedAt included, is exactly as makeEvent stored it. */
  async function expectRowUnchanged() {
    expect(await prisma.event.findUniqueOrThrow({ where: { id: original.id } })).toEqual(original);
  }

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
    ['an expired token', bearerTokenFor(Role.ADMIN, undefined, pastClock)],
  ])(
    'returns 401 UNAUTHORIZED for %s and leaves the row unchanged',
    async (_case, authorization) => {
      const response = await putEvent(original.id, authorization);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized);
      await expectRowUnchanged();
    },
  );

  it('returns 403 FORBIDDEN for a USER with a valid body and leaves the row unchanged', async () => {
    const response = await putEvent(original.id, bearerTokenFor(Role.USER));

    expect(response.status).toBe(403);
    expect(response.body).toEqual(forbidden);
    await expectRowUnchanged();
  });

  it('checks authentication first: no token, malformed id and invalid body give 401, not 400', async () => {
    const response = await putEvent('not-a-uuid', undefined, { category: 'OPERA' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual(unauthorized);
    await expectRowUnchanged();
  });

  it('checks the role before existence: a USER gets 403 for an unknown id, not 404', async () => {
    const response = await putEvent(UNKNOWN_ID, bearerTokenFor(Role.USER));

    expect(response.status).toBe(403);
    expect(response.body).toEqual(forbidden);
    await expectRowUnchanged();
  });
});
