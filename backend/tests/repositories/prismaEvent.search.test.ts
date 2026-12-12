import type { PrismaClient } from '../../src/generated/prisma/client';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeEvent } from '../helpers/factories';

const AFTER = new Date('2030-06-15T12:00:00.000Z');
const SECOND_MS = 1000;

describe('PrismaEventRepository.search with no filters (test database)', () => {
  let prisma: PrismaClient;
  let repository: PrismaEventRepository;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new PrismaEventRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function searchedCodes(): Promise<string[] | undefined> {
    const found = await repository.search({}, AFTER).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it('returns only events strictly after `after` (one exactly at it is excluded)', async () => {
    await makeEvent(prisma, {
      eventCode: 'BEFORE',
      dateTime: new Date(AFTER.getTime() - SECOND_MS),
    });
    await makeEvent(prisma, { eventCode: 'AT', dateTime: new Date(AFTER) });
    await makeEvent(prisma, {
      eventCode: 'JUST-AFTER',
      dateTime: new Date(AFTER.getTime() + SECOND_MS),
    });

    expect(await searchedCodes()).toEqual(['JUST-AFTER']);
  });

  it('orders by dateTime ascending, then eventCode ascending', async () => {
    const sameTime = new Date('2030-07-02T10:00:00.000Z');
    await makeEvent(prisma, { eventCode: 'LAST', dateTime: new Date('2030-07-03T10:00:00.000Z') });
    await makeEvent(prisma, { eventCode: 'TIE-B', dateTime: sameTime });
    await makeEvent(prisma, { eventCode: 'FIRST', dateTime: new Date('2030-07-01T10:00:00.000Z') });
    await makeEvent(prisma, { eventCode: 'TIE-A', dateTime: sameTime });

    expect(await searchedCodes()).toEqual(['FIRST', 'TIE-A', 'TIE-B', 'LAST']);
  });

  it('returns an empty list when nothing is after `after`', async () => {
    await makeEvent(prisma, { dateTime: new Date(AFTER.getTime() - SECOND_MS) });

    expect(await searchedCodes()).toEqual([]);
  });
});
