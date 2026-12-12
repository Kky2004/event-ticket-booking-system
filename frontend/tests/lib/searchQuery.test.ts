import { describe, expect, it } from 'vitest';
import {
  EMPTY_FILTERS,
  filtersFromParams,
  filtersToParams,
  toApiQuery,
  validateFilters,
} from '../../src/lib/searchQuery';
import type { SearchFilters } from '../../src/lib/searchQuery';

function filters(overrides: Partial<SearchFilters>): SearchFilters {
  return { ...EMPTY_FILTERS, ...overrides };
}

const PRICE_FORMAT_ERROR = 'must be a decimal number with at most 2 decimal places, e.g. 19.99';

describe('filtersFromParams', () => {
  it('reads every filter from the URL', () => {
    const params = new URLSearchParams(
      'name=rock&venue=arena&category=SPORTS&from=2026-12-20&to=2026-12-31&minPrice=10&maxPrice=99.5',
    );

    expect(filtersFromParams(params)).toEqual({
      name: 'rock',
      venue: 'arena',
      category: 'SPORTS',
      from: '2026-12-20',
      to: '2026-12-31',
      minPrice: '10',
      maxPrice: '99.5',
    });
  });

  it('gives empty strings for missing parameters and ignores unknown ones', () => {
    expect(filtersFromParams(new URLSearchParams('page=2&sort=asc'))).toEqual(EMPTY_FILTERS);
  });

  it('drops an unknown or lowercase category', () => {
    expect(filtersFromParams(new URLSearchParams('category=OPERA')).category).toBe('');
    expect(filtersFromParams(new URLSearchParams('category=concert')).category).toBe('');
  });

  it('keeps other values as typed (validation happens later)', () => {
    const params = new URLSearchParams('minPrice=abc&from=not-a-date');

    expect(filtersFromParams(params)).toEqual(filters({ minPrice: 'abc', from: 'not-a-date' }));
  });
});

describe('filtersToParams', () => {
  it('writes only the filters that are set, trimmed, in form order', () => {
    const params = filtersToParams(
      filters({
        maxPrice: ' 500 ',
        name: '  rock night ',
        category: 'CONCERT',
        from: '2026-12-20',
      }),
    );

    expect(params.toString()).toBe('name=rock+night&category=CONCERT&from=2026-12-20&maxPrice=500');
  });

  it('writes nothing for empty or whitespace-only filters', () => {
    expect(filtersToParams(filters({ name: '   ', venue: '' })).toString()).toBe('');
  });

  it('round-trips through filtersFromParams', () => {
    const original = filters({
      name: 'rock',
      venue: 'arena',
      category: 'THEATRE',
      from: '2026-12-20',
      to: '2026-12-21',
      minPrice: '0',
      maxPrice: '19.99',
    });

    expect(filtersFromParams(filtersToParams(original))).toEqual(original);
  });
});

describe('toApiQuery', () => {
  it('is empty when no filter is set', () => {
    expect(toApiQuery(EMPTY_FILTERS)).toEqual({});
  });

  it('trims text and prices and leaves out empty values', () => {
    expect(
      toApiQuery(filters({ name: '  rock ', venue: '   ', minPrice: ' 10 ', maxPrice: '' })),
    ).toEqual({ name: 'rock', minPrice: '10' });
  });

  it('passes the category through', () => {
    expect(toApiQuery(filters({ category: 'CONFERENCE' }))).toEqual({ category: 'CONFERENCE' });
  });

  it('sends from as the local start of the day and to as the local end of the day (tests run in UTC+05:30)', () => {
    expect(toApiQuery(filters({ from: '2026-12-20', to: '2026-12-20' }))).toEqual({
      from: '2026-12-19T18:30:00.000Z',
      to: '2026-12-20T18:29:59.999Z',
    });
  });

  it('handles a leap day and the last day of the year', () => {
    expect(toApiQuery(filters({ from: '2028-02-29', to: '2026-12-31' }))).toEqual({
      from: '2028-02-28T18:30:00.000Z',
      to: '2026-12-31T18:29:59.999Z',
    });
  });

  it('throws a RangeError for a date that is not a real day', () => {
    expect(() => toApiQuery(filters({ from: '2026-02-30' }))).toThrow(RangeError);
    expect(() => toApiQuery(filters({ to: 'tomorrow' }))).toThrow(RangeError);
  });
});

describe('validateFilters', () => {
  it('accepts empty filters', () => {
    expect(validateFilters(EMPTY_FILTERS)).toEqual({});
  });

  it('accepts a full valid search, including equal bounds and a zero price', () => {
    expect(
      validateFilters(
        filters({
          name: 'rock',
          venue: 'arena',
          category: 'SPORTS',
          from: '2026-12-20',
          to: '2026-12-20',
          minPrice: '0',
          maxPrice: '0',
        }),
      ),
    ).toEqual({});
  });

  describe('text', () => {
    it('allows 200 characters after trimming and rejects 201', () => {
      expect(validateFilters(filters({ name: ` ${'a'.repeat(200)} ` }))).toEqual({});
      expect(validateFilters(filters({ name: 'a'.repeat(201), venue: 'v'.repeat(201) }))).toEqual({
        name: 'Name must be at most 200 characters',
        venue: 'Venue must be at most 200 characters',
      });
    });
  });

  describe('dates', () => {
    it.each(['2026-02-30', '2026-13-01', '2027-02-29', '20-12-2026', '2026-12-1', 'tomorrow'])(
      'rejects %s as a date',
      (value) => {
        expect(validateFilters(filters({ from: value, to: value }))).toEqual({
          from: 'From must be a valid date',
          to: 'To must be a valid date',
        });
      },
    );

    it('accepts a leap day', () => {
      expect(validateFilters(filters({ from: '2028-02-29' }))).toEqual({});
    });

    it('rejects from later than to, on the from field', () => {
      expect(validateFilters(filters({ from: '2026-12-21', to: '2026-12-20' }))).toEqual({
        from: 'From must not be later than To',
      });
    });

    it('reports only the format error when one of the dates is invalid', () => {
      expect(validateFilters(filters({ from: '2026-12-32', to: '2026-12-20' }))).toEqual({
        from: 'From must be a valid date',
      });
      expect(validateFilters(filters({ from: '2026-12-21', to: 'soon' }))).toEqual({
        to: 'To must be a valid date',
      });
    });
  });

  describe('prices', () => {
    it.each(['0', '7', '19.9', '19.99', ' 25 ', '99999999.99'])('accepts %j', (value) => {
      expect(validateFilters(filters({ minPrice: value, maxPrice: value }))).toEqual({});
    });

    it.each(['abc', '-5', '+5', '1e3', '19.999', '0x10', '.5', '5.', '1,000', 'NaN'])(
      'rejects %j as a price',
      (value) => {
        expect(validateFilters(filters({ minPrice: value, maxPrice: value }))).toEqual({
          minPrice: `Min price ${PRICE_FORMAT_ERROR}`,
          maxPrice: `Max price ${PRICE_FORMAT_ERROR}`,
        });
      },
    );

    it('rejects prices of 100000000 or more', () => {
      expect(validateFilters(filters({ minPrice: '100000000', maxPrice: '100000000.00' }))).toEqual(
        {
          minPrice: 'Min price must be less than 100000000',
          maxPrice: 'Max price must be less than 100000000',
        },
      );
    });

    it('rejects a min price above the max price, on the min field, comparing numbers', () => {
      expect(validateFilters(filters({ minPrice: '10', maxPrice: '9.99' }))).toEqual({
        minPrice: 'Min price must not be greater than Max price',
      });
      // As text "9" > "10"; as numbers it is fine.
      expect(validateFilters(filters({ minPrice: '9', maxPrice: '10' }))).toEqual({});
      expect(validateFilters(filters({ minPrice: '19.9', maxPrice: '19.90' }))).toEqual({});
    });

    it('reports only the format error when either price is invalid', () => {
      expect(validateFilters(filters({ minPrice: 'abc', maxPrice: '5' }))).toEqual({
        minPrice: `Min price ${PRICE_FORMAT_ERROR}`,
      });
      expect(validateFilters(filters({ minPrice: '50', maxPrice: '19.999' }))).toEqual({
        maxPrice: `Max price ${PRICE_FORMAT_ERROR}`,
      });
      expect(validateFilters(filters({ minPrice: '100000000', maxPrice: '5' }))).toEqual({
        minPrice: 'Min price must be less than 100000000',
      });
    });
  });

  it('reports every invalid field at once', () => {
    expect(
      validateFilters(
        filters({
          name: 'n'.repeat(201),
          from: '2026-12-21',
          to: '2026-12-20',
          minPrice: '10',
          maxPrice: '5',
        }),
      ),
    ).toEqual({
      name: 'Name must be at most 200 characters',
      from: 'From must not be later than To',
      minPrice: 'Min price must not be greater than Max price',
    });
  });
});
