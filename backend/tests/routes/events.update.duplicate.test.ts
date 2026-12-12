import request from 'supertest';
import type { Express } from 'express';
import type { Event, PrismaClient } from '../../src/generated/prisma/client';
import { Role } from '../../src/generated/prisma/enums';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';
import { BarrierEventRepository } from '../helpers/fakes/barrierEventRepository';

const eventCodeTaken = {
  error: { code: 'EVENT_CODE_TAKEN', message: 'An event with this event code already exists' },
};

describe('PUT /api/events/:id with an event code that is already taken', () => {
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
    rock = await makeEvent(prisma, { eventCode: 'ROCK-2027', name: 'Rock Night' });
    jazz = await makeEvent(prisma, { eventCode: 'JAZZ-2027', name: 'Jazz Evening' });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function putEvent(target: Express, id: string, body: object) {
    return request(target)
      .put(`/api/events/${id}`)
      .set('Authorization', bearerTokenFor(Role.ADMIN))
      .send(body);
  }

  function rowOf(event: Event) {
    return prisma.event.findUniqueOrThrow({ where: { id: event.id } });
  }

  it.each([['JAZZ-2027'], ['  jazz-2027 ']])(
    "returns 409 EVENT_CODE_TAKEN for another event's code %p and changes neither row",
    async (eventCode) => {
      const response = await putEvent(app, rock.id, {
        eventCode,
        name: 'Renamed',
        venue: 'Elsewhere',
      });

      expect(response.status).toBe(409);
      expect(response.body).toEqual(eventCodeTaken);
      expect(await rowOf(rock)).toEqual(rock);
      expect(await rowOf(jazz)).toEqual(jazz);
    },
  );

  it("returns 200 for the event's own code in a different case", async () => {
    const response = await putEvent(app, rock.id, { eventCode: ' rock-2027 ', name: 'Renamed' });

    expect(response.status).toBe(200);
    expect(await rowOf(rock)).toMatchObject({ eventCode: 'ROCK-2027', name: 'Renamed' });
  });

  it('lets exactly one of two simultaneous updates to the same new code win; the other gets 409', async () => {
    // Both requests pass the service's findByCode check before either writes, so only the
    // database unique constraint (Prisma P2002) can reject the second one.
    const racingApp = createTestApp(prisma, {
      events: new BarrierEventRepository(new PrismaEventRepository(prisma), 2),
    });

    const responses = await Promise.all([
      putEvent(racingApp, rock.id, { eventCode: 'POP-2027' }),
      putEvent(racingApp, jazz.id, { eventCode: 'pop-2027' }),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(responses.find((response) => response.status === 409)?.body).toEqual(eventCodeTaken);
    // The winner holds the new code; the loser keeps its original one, so codes stay distinct.
    const rockWon = responses[0].status === 200;
    expect((await rowOf(rock)).eventCode).toBe(rockWon ? 'POP-2027' : 'ROCK-2027');
    expect((await rowOf(jazz)).eventCode).toBe(rockWon ? 'JAZZ-2027' : 'POP-2027');
  });
});
