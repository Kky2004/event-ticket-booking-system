import { CATEGORIES } from '../api/types';
import type { Category } from '../api/types';

/**
 * The search form's values, as typed: every field is a string ('' = not set). Dates are
 * calendar days (`yyyy-mm-dd`, as `<input type="date">` gives them); prices are decimal text.
 */
export interface SearchFilters {
  name: string;
  venue: string;
  category: Category | '';
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
}

/** A search filter field. */
export type FilterField = keyof SearchFilters;

/** One error message per invalid field. */
export type FilterErrors = Partial<Record<FilterField, string>>;

/** Query parameters of GET /api/events/search; only the filters that are set. */
export interface EventSearchQuery {
  name?: string;
  venue?: string;
  category?: Category;
  /** ISO 8601 instant: the local start of the chosen `from` day. */
  from?: string;
  /** ISO 8601 instant: the local end of the chosen `to` day. */
  to?: string;
  minPrice?: string;
  maxPrice?: string;
}

/** The search form with nothing filled in. */
export const EMPTY_FILTERS: Readonly<SearchFilters> = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
};

/** Longest name or venue search text (after trimming), as in the backend. */
export const SEARCH_TEXT_MAX_LENGTH = 200;

/** Prices must be below this, as the backend's Decimal(10,2) column. */
const PRICE_EXCLUSIVE_MAX_CENTS = 100_000_000 * 100;

/** Every filter field, in form (and URL) order. */
export const FILTER_FIELDS: readonly FilterField[] = [
  'name',
  'venue',
  'category',
  'from',
  'to',
  'minPrice',
  'maxPrice',
];

const LABELS: Record<FilterField, string> = {
  name: 'Name',
  venue: 'Venue',
  category: 'Category',
  from: 'From',
  to: 'To',
  minPrice: 'Min price',
  maxPrice: 'Max price',
};

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Reads the filters from the page URL. Missing parameters become '', an unknown category
 * becomes '', and unknown parameters are ignored; nothing is validated here.
 *
 * @param params - The URL's search parameters.
 * @returns The filters to show in the form.
 */
export function filtersFromParams(params: URLSearchParams): SearchFilters {
  const read = (field: FilterField): string => params.get(field) ?? '';
  const category = read('category');
  return {
    name: read('name'),
    venue: read('venue'),
    category: isCategory(category) ? category : '',
    from: read('from'),
    to: read('to'),
    minPrice: read('minPrice'),
    maxPrice: read('maxPrice'),
  };
}

/**
 * Writes the filters to URL parameters, trimmed, leaving out empty ones, in form order.
 *
 * @param filters - The form's values.
 * @returns The URL search parameters.
 */
export function filtersToParams(filters: SearchFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const field of FILTER_FIELDS) {
    const value = filters[field].trim();
    if (value !== '') {
      params.set(field, value);
    }
  }
  return params;
}

/**
 * Builds the API query from valid filters: values trimmed, empty ones left out, `from` as the
 * local start of its day and `to` as the local end of its day (ISO 8601 instants).
 *
 * @param filters - Filters that passed {@link validateFilters}.
 * @returns The query for GET /api/events/search.
 * @throws {RangeError} If a date is not a valid `yyyy-mm-dd` day.
 */
export function toApiQuery(filters: SearchFilters): EventSearchQuery {
  const query: EventSearchQuery = {};
  const name = filters.name.trim();
  const venue = filters.venue.trim();
  const from = filters.from.trim();
  const to = filters.to.trim();
  const minPrice = filters.minPrice.trim();
  const maxPrice = filters.maxPrice.trim();
  if (name !== '') query.name = name;
  if (venue !== '') query.venue = venue;
  if (filters.category !== '') query.category = filters.category;
  if (from !== '') query.from = localDayBoundary(from, 'start').toISOString();
  if (to !== '') query.to = localDayBoundary(to, 'end').toISOString();
  if (minPrice !== '') query.minPrice = minPrice;
  if (maxPrice !== '') query.maxPrice = maxPrice;
  return query;
}

/**
 * Checks the filters with the backend's rules, so the form can show errors before a request:
 * text at most 200 characters, dates real `yyyy-mm-dd` days, prices matching
 * `^\d+(\.\d{1,2})?$` and below 100,000,000, `from` not after `to` and `minPrice` not above
 * `maxPrice`. A cross-field check runs only when both of its values are valid themselves.
 *
 * @param filters - The form's values.
 * @returns The error for each invalid field; empty when all are valid.
 */
export function validateFilters(filters: SearchFilters): FilterErrors {
  const errors: FilterErrors = {};

  for (const field of ['name', 'venue'] as const) {
    if (filters[field].trim().length > SEARCH_TEXT_MAX_LENGTH) {
      errors[field] =
        `${LABELS[field]} must be at most ${String(SEARCH_TEXT_MAX_LENGTH)} characters`;
    }
  }

  const days = { from: filters.from.trim(), to: filters.to.trim() };
  for (const field of ['from', 'to'] as const) {
    if (days[field] !== '' && parseDay(days[field]) === null) {
      errors[field] = `${LABELS[field]} must be a valid date`;
    }
  }
  if (bothValid(days.from, days.to, errors.from, errors.to) && days.from > days.to) {
    errors.from = 'From must not be later than To';
  }

  const cents = { minPrice: null as number | null, maxPrice: null as number | null };
  for (const field of ['minPrice', 'maxPrice'] as const) {
    const value = filters[field].trim();
    if (value === '') continue;
    if (!PRICE_PATTERN.test(value)) {
      errors[field] =
        `${LABELS[field]} must be a decimal number with at most 2 decimal places, e.g. 19.99`;
      continue;
    }
    const amount = priceToCents(value);
    if (amount >= PRICE_EXCLUSIVE_MAX_CENTS) {
      errors[field] = `${LABELS[field]} must be less than 100000000`;
      continue;
    }
    cents[field] = amount;
  }
  if (cents.minPrice !== null && cents.maxPrice !== null && cents.minPrice > cents.maxPrice) {
    errors.minPrice = 'Min price must not be greater than Max price';
  }

  return errors;
}

function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

/** True when both values are set and neither has an error. */
function bothValid(
  a: string,
  b: string,
  aError: string | undefined,
  bError: string | undefined,
): boolean {
  return a !== '' && b !== '' && aError === undefined && bError === undefined;
}

/** Parses a `yyyy-mm-dd` day that exists in the calendar, or returns null. */
function parseDay(value: string): { year: number; month: number; day: number } | null {
  const match = DAY_PATTERN.exec(value);
  if (match === null) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  const exists =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return exists ? { year, month, day } : null;
}

/** The first or last millisecond of a calendar day in the local time zone. */
function localDayBoundary(value: string, edge: 'start' | 'end'): Date {
  const day = parseDay(value);
  if (day === null) {
    throw new RangeError(`Not a valid date: ${value}`);
  }
  return edge === 'start'
    ? new Date(day.year, day.month - 1, day.day, 0, 0, 0, 0)
    : new Date(day.year, day.month - 1, day.day, 23, 59, 59, 999);
}

/** A price matching PRICE_PATTERN as whole cents, without floating-point arithmetic. */
function priceToCents(value: string): number {
  const [whole = '0', fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
