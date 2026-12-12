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

describe('GET /api/events/search with no filters', () => {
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

  function search(authorization: string = bearerTokenFor(Role.USER)) {
    return request(app).get('/api/events/search').set('Authorization', authorization);
  }

  /** The listed codes, or undefined if the body has no events list (so assertions report it). */
  function codesOf(body: unknown): string[] | undefined {
    return (body as Partial<ListBody>).events?.map((event) => event.eventCode);
  }

  it('returns only upcoming events, sorted by dateTime then eventCode', async () => {
    const sameTime = daysFromNow(2);
    await makeEvent(prisma, { eventCode: 'LAST', dateTime: daysFromNow(3) });
    await makeEvent(prisma, { eventCode: 'PAST', dateTime: daysFromNow(-1) });
    await makeEvent(prisma, { eventCode: 'TIE-B', dateTime: sameTime });
    await makeEvent(prisma, { eventCode: 'FIRST', dateTime: daysFromNow(1) });
    await makeEvent(prisma, { eventCode: 'TIE-A', dateTime: sameTime });

    const response = await search();

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['FIRST', 'TIE-A', 'TIE-B', 'LAST']);
  });

  it('returns exactly the same body as GET /api/events', async () => {
    await makeEvent(prisma, { eventCode: 'PAST', dateTime: daysFromNow(-3) });
    await makeEvent(prisma, { eventCode: 'SOLD-OUT', seatsAvailable: 0 });
    await makeEvent(prisma, { eventCode: 'SOON', dateTime: daysFromNow(1) });
    const authorization = bearerTokenFor(Role.USER);

    const searched = await search(authorization);
    const listed = await request(app).get('/api/events').set('Authorization', authorization);

    expect(searched.status).toBe(200);
    expect(searched.body).toEqual(listed.body);
  });

  it('returns 200 with an empty list when nothing is upcoming', async () => {
    await makeEvent(prisma, { dateTime: daysFromNow(-2) });

    const response = await search();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it.each([[Role.USER], [Role.ADMIN]])('returns 200 for a %s token', async (role) => {
    await makeEvent(prisma);

    const response = await search(bearerTokenFor(role));

    expect(response.status).toBe(200);
    expect((response.body as ListBody).events).toHaveLength(1);
  });

  it.each([
    ['no Authorization header', undefined],
    ['a malformed token', 'Bearer not.a.jwt'],
  ])('returns 401 UNAUTHORIZED for %s', async (_case, authorization) => {
    const response = await request(app)
      .get('/api/events/search')
      .set(authorization === undefined ? {} : { Authorization: authorization });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' },
    });
  });
});
