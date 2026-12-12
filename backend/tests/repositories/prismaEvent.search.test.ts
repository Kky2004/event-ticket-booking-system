import type { PrismaClient } from '../../src/generated/prisma/client';
import { Category } from '../../src/generated/prisma/enums';
import type { EventSearchFilters } from '../../src/repositories/event.repository';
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

describe('PrismaEventRepository.search by name and venue (test database)', () => {
  let prisma: PrismaClient;
  let repository: PrismaEventRepository;
  let offsetSeconds = 0;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new PrismaEventRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    offsetSeconds = 0;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** Inserts an event after AFTER; each call is one second later than the previous one. */
  async function store(eventCode: string, name: string, venue = 'Main Hall'): Promise<void> {
    offsetSeconds += 1;
    await makeEvent(prisma, {
      eventCode,
      name,
      venue,
      dateTime: new Date(AFTER.getTime() + offsetSeconds * SECOND_MS),
    });
  }

  async function storeSample(): Promise<void> {
    await store('ROCK-ARENA', 'Rock Night', 'City Arena');
    await store('ROCK-HALL', 'Classic Rock Legends', 'Blue Hall');
    await store('JAZZ-ARENA', 'Jazz Evening', 'Arena North');
  }

  async function searchedCodes(filters: EventSearchFilters): Promise<string[] | undefined> {
    const found = await repository.search(filters, AFTER).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it('matches part of the name, ignoring case', async () => {
    await storeSample();

    expect(await searchedCodes({ name: 'rOcK' })).toEqual(['ROCK-ARENA', 'ROCK-HALL']);
  });

  it('matches part of the venue, ignoring case', async () => {
    await storeSample();

    expect(await searchedCodes({ venue: 'ARENA' })).toEqual(['ROCK-ARENA', 'JAZZ-ARENA']);
  });

  it('requires both to match when name and venue are given', async () => {
    await storeSample();

    expect(await searchedCodes({ name: 'rock', venue: 'arena' })).toEqual(['ROCK-ARENA']);
  });

  it('returns an empty list when nothing matches', async () => {
    await storeSample();

    expect(await searchedCodes({ name: 'opera' })).toEqual([]);
  });

  it('still excludes events that are not after `after`', async () => {
    await makeEvent(prisma, {
      eventCode: 'ROCK-AT',
      name: 'Rock At',
      dateTime: new Date(AFTER),
    });
    await store('ROCK-LATER', 'Rock Later');

    expect(await searchedCodes({ name: 'rock' })).toEqual(['ROCK-LATER']);
  });

  describe('treats LIKE special characters literally', () => {
    beforeEach(async () => {
      await store('PERCENT', '100% Rock', 'Hall 50% Off');
      await store('ZEROS', '1000 Rock', 'Hall 500 Off');
      await store('UNDERSCORE', 'A_B Live');
      await store('LETTER-X', 'AXB Live');
      await store('BACKSLASH', 'Back\\slash Party');
      await store('NO-BACKSLASH', 'Backslash Party');
    });

    it.each([
      ['% in the name', { name: '0%' }, ['PERCENT']],
      ['% alone', { name: '%' }, ['PERCENT']],
      ['_ in the name', { name: 'a_b' }, ['UNDERSCORE']],
      ['_ alone', { name: '_' }, ['UNDERSCORE']],
      ['\\ alone', { name: '\\' }, ['BACKSLASH']],
      ['\\ before a letter', { name: 'k\\s' }, ['BACKSLASH']],
      ['% in the venue', { venue: '0%' }, ['PERCENT']],
    ])('matches %s literally', async (_case, filters: EventSearchFilters, expected) => {
      expect(await searchedCodes(filters)).toEqual(expected);
    });
  });
});

describe('PrismaEventRepository.search by category (test database)', () => {
  let prisma: PrismaClient;
  let repository: PrismaEventRepository;
  let offsetSeconds = 0;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new PrismaEventRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    offsetSeconds = 0;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** Inserts an event after AFTER; each call is one second later than the previous one. */
  async function store(eventCode: string, category: Category, name = 'Some Event'): Promise<void> {
    offsetSeconds += 1;
    await makeEvent(prisma, {
      eventCode,
      category,
      name,
      dateTime: new Date(AFTER.getTime() + offsetSeconds * SECOND_MS),
    });
  }

  async function storeOnePerCategory(): Promise<void> {
    await store('CONCERT-1', Category.CONCERT);
    await store('CONFERENCE-1', Category.CONFERENCE);
    await store('SPORTS-1', Category.SPORTS);
    await store('THEATRE-1', Category.THEATRE);
  }

  async function searchedCodes(filters: EventSearchFilters): Promise<string[] | undefined> {
    const found = await repository.search(filters, AFTER).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it.each(Object.values(Category))('returns only %s events', async (category) => {
    await storeOnePerCategory();

    expect(await searchedCodes({ category })).toEqual([`${category}-1`]);
  });

  it('combines category with name (AND)', async () => {
    await store('ROCK-CONCERT', Category.CONCERT, 'Rock Night');
    await store('JAZZ-CONCERT', Category.CONCERT, 'Jazz Evening');
    await store('ROCK-THEATRE', Category.THEATRE, 'Rock Opera');

    expect(await searchedCodes({ category: Category.CONCERT, name: 'rock' })).toEqual([
      'ROCK-CONCERT',
    ]);
  });

  it('still excludes events that are not after `after`', async () => {
    await makeEvent(prisma, {
      eventCode: 'SPORTS-AT',
      category: Category.SPORTS,
      dateTime: new Date(AFTER),
    });
    await store('SPORTS-LATER', Category.SPORTS);

    expect(await searchedCodes({ category: Category.SPORTS })).toEqual(['SPORTS-LATER']);
  });

  it('returns an empty list when no event has that category', async () => {
    await store('CONCERT-1', Category.CONCERT);

    expect(await searchedCodes({ category: Category.SPORTS })).toEqual([]);
  });
});
