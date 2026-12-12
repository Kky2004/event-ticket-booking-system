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

/**
 * Reads the filters from the page URL. Missing parameters become '', an unknown category
 * becomes '', and unknown parameters are ignored; nothing is validated here.
 *
 * @param params - The URL's search parameters.
 * @returns The filters to show in the form.
 */
export function filtersFromParams(_params: URLSearchParams): SearchFilters {
  throw new Error('Not implemented');
}

/**
 * Writes the filters to URL parameters, trimmed, leaving out empty ones, in form order.
 *
 * @param filters - The form's values.
 * @returns The URL search parameters.
 */
export function filtersToParams(_filters: SearchFilters): URLSearchParams {
  throw new Error('Not implemented');
}

/**
 * Builds the API query from valid filters: values trimmed, empty ones left out, `from` as the
 * local start of its day and `to` as the local end of its day (ISO 8601 instants).
 *
 * @param filters - Filters that passed {@link validateFilters}.
 * @returns The query for GET /api/events/search.
 * @throws {RangeError} If a date is not a valid `yyyy-mm-dd` day.
 */
export function toApiQuery(_filters: SearchFilters): EventSearchQuery {
  throw new Error('Not implemented');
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
export function validateFilters(_filters: SearchFilters): FilterErrors {
  throw new Error('Not implemented');
}
