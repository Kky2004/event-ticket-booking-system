import { Prisma } from '../../src/generated/prisma/client';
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

/**
 * Rows are returned only if dateTime > after (strict) AND from <= dateTime <= to (inclusive),
 * so a `from` at or before `after` never brings back earlier rows.
 */
describe('PrismaEventRepository.search by date range (test database)', () => {
  const HOUR_MS = 60 * 60 * 1000;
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

  /** AFTER plus `hours` (negative for earlier). */
  function at(hours: number): Date {
    return new Date(AFTER.getTime() + hours * HOUR_MS);
  }

  async function store(eventCode: string, dateTime: Date, name = 'Some Event'): Promise<void> {
    await makeEvent(prisma, { eventCode, dateTime, name });
  }

  async function searchedCodes(filters: EventSearchFilters): Promise<string[] | undefined> {
    const found = await repository.search(filters, AFTER).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  /** Rows at AFTER+10h-1s, +10h (from), +15h, +20h (to) and +20h+1s. */
  async function storeAroundRange(): Promise<void> {
    await store('BEFORE-FROM', new Date(at(10).getTime() - SECOND_MS));
    await store('AT-FROM', at(10));
    await store('INSIDE', at(15));
    await store('AT-TO', at(20));
    await store('AFTER-TO', new Date(at(20).getTime() + SECOND_MS));
  }

  it('includes rows exactly at from and exactly at to, excludes those just outside', async () => {
    await storeAroundRange();

    expect(await searchedCodes({ from: at(10), to: at(20) })).toEqual([
      'AT-FROM',
      'INSIDE',
      'AT-TO',
    ]);
  });

  it('applies from alone as an inclusive lower bound', async () => {
    await storeAroundRange();

    expect(await searchedCodes({ from: at(15) })).toEqual(['INSIDE', 'AT-TO', 'AFTER-TO']);
  });

  it('applies to alone as an inclusive upper bound, still only after `after`', async () => {
    await store('EARLIER', at(-1));
    await storeAroundRange();

    expect(await searchedCodes({ to: at(10) })).toEqual(['BEFORE-FROM', 'AT-FROM']);
  });

  it('matches only rows at exactly that instant when from equals to', async () => {
    await storeAroundRange();

    expect(await searchedCodes({ from: at(15), to: at(15) })).toEqual(['INSIDE']);
  });

  it('does not return rows at or before `after` when from is earlier', async () => {
    await store('EARLIER', at(-2));
    await store('AT-AFTER', new Date(AFTER));
    await store('LATER', at(2));

    expect(await searchedCodes({ from: at(-5), to: at(5) })).toEqual(['LATER']);
  });

  it('combines the range with name (AND)', async () => {
    await store('ROCK-IN', at(12), 'Rock Night');
    await store('JAZZ-IN', at(13), 'Jazz Evening');
    await store('ROCK-OUT', at(30), 'Rock Late');

    expect(await searchedCodes({ from: at(10), to: at(20), name: 'rock' })).toEqual(['ROCK-IN']);
  });

  it('returns an empty list when no row is in the range', async () => {
    await store('LATER', at(30));

    expect(await searchedCodes({ from: at(10), to: at(20) })).toEqual([]);
  });
});

describe('PrismaEventRepository.search by price range (test database)', () => {
  const decimal = (value: string) => new Prisma.Decimal(value);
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
  async function store(eventCode: string, price: string, name = 'Some Event'): Promise<void> {
    offsetSeconds += 1;
    await makeEvent(prisma, {
      eventCode,
      name,
      ticketPrice: decimal(price),
      dateTime: new Date(AFTER.getTime() + offsetSeconds * SECOND_MS),
    });
  }

  /** FREE 0, BELOW-MIN 19.98, AT-MIN 19.99, INSIDE 25.00, AT-MAX 49.99, ABOVE-MAX 50.00. */
  async function storePriced(): Promise<void> {
    await store('FREE', '0');
    await store('BELOW-MIN', '19.98');
    await store('AT-MIN', '19.99');
    await store('INSIDE', '25.00');
    await store('AT-MAX', '49.99');
    await store('ABOVE-MAX', '50.00');
  }

  async function searchedCodes(filters: EventSearchFilters): Promise<string[] | undefined> {
    const found = await repository.search(filters, AFTER).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it('includes rows priced exactly at minPrice and maxPrice', async () => {
    await storePriced();

    expect(await searchedCodes({ minPrice: decimal('19.99'), maxPrice: decimal('49.99') })).toEqual(
      ['AT-MIN', 'INSIDE', 'AT-MAX'],
    );
  });

  it('applies minPrice alone', async () => {
    await storePriced();

    expect(await searchedCodes({ minPrice: decimal('19.99') })).toEqual([
      'AT-MIN',
      'INSIDE',
      'AT-MAX',
      'ABOVE-MAX',
    ]);
  });

  it('applies maxPrice alone', async () => {
    await storePriced();

    expect(await searchedCodes({ maxPrice: decimal('19.99') })).toEqual([
      'FREE',
      'BELOW-MIN',
      'AT-MIN',
    ]);
  });

  it('matches only that price when minPrice equals maxPrice', async () => {
    await storePriced();

    expect(await searchedCodes({ minPrice: decimal('19.99'), maxPrice: decimal('19.99') })).toEqual(
      ['AT-MIN'],
    );
  });

  it('finds free rows with maxPrice 0', async () => {
    await storePriced();

    expect(await searchedCodes({ maxPrice: decimal('0') })).toEqual(['FREE']);
  });

  it('still excludes rows that are not after `after`', async () => {
    await makeEvent(prisma, {
      eventCode: 'AT-AFTER',
      ticketPrice: decimal('25.00'),
      dateTime: new Date(AFTER),
    });
    await store('LATER', '25.00');

    expect(await searchedCodes({ minPrice: decimal('20'), maxPrice: decimal('30') })).toEqual([
      'LATER',
    ]);
  });

  it('combines the price range with name (AND)', async () => {
    await store('ROCK-IN', '25.00', 'Rock Night');
    await store('JAZZ-IN', '25.00', 'Jazz Evening');
    await store('ROCK-OUT', '99.00', 'Rock Late');

    expect(
      await searchedCodes({ minPrice: decimal('20'), maxPrice: decimal('30'), name: 'rock' }),
    ).toEqual(['ROCK-IN']);
  });

  it('returns an empty list when no price is in the range', async () => {
    await storePriced();

    expect(await searchedCodes({ minPrice: decimal('60'), maxPrice: decimal('70') })).toEqual([]);
  });
});

/**
 * All filters together: a row is returned only if it is after `after` AND matches name, venue,
 * category, from/to and minPrice/maxPrice. Each MISS-* row fails exactly one of them.
 */
describe('PrismaEventRepository.search with every filter combined (test database)', () => {
  const HOUR_MS = 60 * 60 * 1000;
  const decimal = (value: string) => new Prisma.Decimal(value);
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

  /** AFTER plus `hours` (negative for earlier). */
  function at(hours: number): Date {
    return new Date(AFTER.getTime() + hours * HOUR_MS);
  }

  const allFilters: EventSearchFilters = {
    name: 'rock',
    venue: 'arena',
    category: Category.CONCERT,
    from: at(10),
    to: at(20),
    minPrice: decimal('19.99'),
    maxPrice: decimal('49.99'),
  };

  /** Inserts a row that matches allFilters, with the given fields changed. */
  async function store(
    eventCode: string,
    changes: {
      name?: string;
      venue?: string;
      category?: Category;
      dateTime?: Date;
      price?: string;
    },
  ): Promise<void> {
    await makeEvent(prisma, {
      eventCode,
      name: changes.name ?? 'Rock Night',
      venue: changes.venue ?? 'City Arena',
      category: changes.category ?? Category.CONCERT,
      dateTime: changes.dateTime ?? at(15),
      ticketPrice: decimal(changes.price ?? '25.00'),
    });
  }

  async function storeMatchesAndNearMisses(): Promise<void> {
    // Inserted latest first, so the expected order proves the sort.
    await store('MATCH-LATE', {
      name: 'ROCK Legends',
      venue: 'Arena North',
      dateTime: at(20),
      price: '49.99',
    });
    await store('MATCH-EARLY', { dateTime: at(10), price: '19.99' });
    await store('MISS-NAME', { name: 'Jazz Night' });
    await store('MISS-VENUE', { venue: 'Blue Hall' });
    await store('MISS-CATEGORY', { category: Category.SPORTS });
    await store('MISS-BEFORE-FROM', { dateTime: new Date(at(10).getTime() - SECOND_MS) });
    await store('MISS-AFTER-TO', { dateTime: new Date(at(20).getTime() + SECOND_MS) });
    await store('MISS-BELOW-MIN', { price: '19.98' });
    await store('MISS-ABOVE-MAX', { price: '50.00' });
  }

  async function searchedCodes(filters: EventSearchFilters): Promise<string[] | undefined> {
    const found = await repository.search(filters, AFTER).catch(() => undefined);
    return found?.map((event) => event.eventCode);
  }

  it('returns only the rows matching every filter, sorted by dateTime', async () => {
    await storeMatchesAndNearMisses();

    expect(await searchedCodes(allFilters)).toEqual(['MATCH-EARLY', 'MATCH-LATE']);
  });

  it('excludes a row at or before `after` that matches every filter (from earlier)', async () => {
    await store('MISS-AT-AFTER', { dateTime: new Date(AFTER) });
    await store('MISS-EARLIER', { dateTime: at(-1) });
    await store('MATCH', { dateTime: at(1) });

    expect(await searchedCodes({ ...allFilters, from: at(-5) })).toEqual(['MATCH']);
  });

  it('returns an empty list when no row matches all filters', async () => {
    await storeMatchesAndNearMisses();

    expect(await searchedCodes({ ...allFilters, category: Category.THEATRE })).toEqual([]);
  });
});
