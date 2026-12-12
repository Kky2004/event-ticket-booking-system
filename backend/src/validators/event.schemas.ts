import { z } from 'zod';
import { Prisma } from '../generated/prisma/client';
import { Category } from '../generated/prisma/enums';
import { bodyMustBeObject, requiredOfType, requiredString } from './common';

/** Limits shared by the create and (cycle 21) update event schemas. */
export const EVENT_LIMITS = {
  eventCodeMaxLength: 50,
  nameMaxLength: 200,
  venueMaxLength: 200,
  /** The ticketPrice column is Decimal(10,2): 2 decimal places, at most 8 integer digits. */
  ticketPriceMaxDecimalPlaces: 2,
  ticketPriceExclusiveMax: new Prisma.Decimal('100000000'),
  /** The seatsAvailable column is a PostgreSQL integer (int4). */
  seatsAvailableMax: 2_147_483_647,
} as const;

const CATEGORY_VALUES = Object.values(Category);
const categoryMessage = `Category must be one of: ${CATEGORY_VALUES.join(', ')}`;
/** Error message for a value that is not an ISO 8601 date-time with an offset. */
function isoDateTimeMessage(label: string): string {
  return `${label} must be an ISO 8601 date-time with seconds and a time zone offset, e.g. 2027-03-01T19:30:00Z`;
}
const dateTimeFormatMessage = isoDateTimeMessage('Date and time');

/** A required string, trimmed, non-empty and at most `maxLength` characters after trimming. */
function trimmedText(label: string, maxLength: number) {
  return requiredString(label)
    .trim()
    .min(1, { error: `${label} is required` })
    .max(maxLength, { error: `${label} must be at most ${String(maxLength)} characters` });
}

/**
 * ticketPrice: a JSON number converted to a Prisma.Decimal from its shortest decimal string
 * (`String(value)`, exact for any value with at most 2 decimals, including exponent forms
 * like `1e-7`); every range check is done on the Decimal, never with float arithmetic.
 */
const ticketPrice = z
  .number({ error: requiredOfType('Ticket price', 'a number') })
  .transform((value, ctx) => {
    const price = new Prisma.Decimal(String(value));
    const problem = price.isNegative()
      ? 'Ticket price must not be negative'
      : price.greaterThanOrEqualTo(EVENT_LIMITS.ticketPriceExclusiveMax)
        ? `Ticket price must be less than ${EVENT_LIMITS.ticketPriceExclusiveMax.toFixed()}`
        : price.decimalPlaces() > EVENT_LIMITS.ticketPriceMaxDecimalPlaces
          ? `Ticket price must have at most ${String(EVENT_LIMITS.ticketPriceMaxDecimalPlaces)} decimal places`
          : undefined;
    if (problem !== undefined) {
      ctx.issues.push({ code: 'custom', message: problem, input: value });
      return z.NEVER;
    }
    return price;
  });

/** Field schemas of an event body, shared with the update schema (cycle 21). */
export const eventFields = {
  eventCode: trimmedText('Event code', EVENT_LIMITS.eventCodeMaxLength),
  name: trimmedText('Name', EVENT_LIMITS.nameMaxLength),
  venue: trimmedText('Venue', EVENT_LIMITS.venueMaxLength),
  category: z.enum(Category, {
    error: (issue) => (issue.input === undefined ? 'Category is required' : categoryMessage),
  }),
  dateTime: requiredString('Date and time')
    .pipe(z.iso.datetime({ offset: true, error: dateTimeFormatMessage }))
    .transform((value) => new Date(value)),
  ticketPrice,
  seatsAvailable: z
    .number({ error: requiredOfType('Seats available', 'a number') })
    .int({ error: 'Seats available must be a whole number' })
    .min(0, { error: 'Seats available must not be negative' })
    .max(EVENT_LIMITS.seatsAvailableMax, {
      error: `Seats available must be at most ${String(EVENT_LIMITS.seatsAvailableMax)}`,
    }),
};

/**
 * Body of POST /api/events, parsed into a CreateEventInput (dateTime as a Date, ticketPrice
 * as a Prisma.Decimal). Unknown fields are stripped. Only the shape is checked here; business
 * rules (future date, unique code) live in EventService.
 */
export const createEventSchema = z.object(eventFields, bodyMustBeObject);

/**
 * Body of PUT /api/events/:id: every create field optional, seatsAvailable omitted (so it is
 * stripped like any unknown field; it changes only through add-seats and bookings). A body
 * with no updatable field left after stripping is rejected.
 */
export const updateEventSchema = z
  .object(eventFields, bodyMustBeObject)
  .omit({ seatsAvailable: true })
  .partial()
  .refine((body) => Object.keys(body).length > 0, {
    error: 'At least one field is required',
  });

/** Route params of /api/events/:id. */
export const eventIdParamsSchema = z.object({
  id: z.uuid({ error: 'Event id must be a valid UUID' }),
});

/** Longest accepted search text (after trimming), in characters. */
export const SEARCH_TEXT_MAX_LENGTH = 200;

/**
 * A search-text query parameter: a single value, trimmed, 1 to SEARCH_TEXT_MAX_LENGTH
 * characters, given once.
 *
 * @param label - Human-readable parameter name, e.g. `Name`.
 * @returns A zod schema producing the trimmed string.
 */
function searchText(label: string) {
  return singleQueryString(label)
    .trim()
    .min(1, { error: `${label} must not be empty` })
    .max(SEARCH_TEXT_MAX_LENGTH, {
      error: `${label} must be at most ${String(SEARCH_TEXT_MAX_LENGTH)} characters`,
    });
}

/**
 * A date-time query parameter in the same format as an event's dateTime (ISO 8601 with an
 * offset), given once, parsed to a Date.
 *
 * @param label - Human-readable parameter name, e.g. `From`.
 * @returns A zod schema producing a Date.
 */
function queryDateTime(label: string) {
  return singleQueryString(label)
    .pipe(z.iso.datetime({ offset: true, error: isoDateTimeMessage(label) }))
    .transform((value) => new Date(value));
}

/** A plain decimal price: digits, optionally a point and one or two more digits. */
const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * A price query parameter, given once, as a plain decimal string (PRICE_PATTERN: no sign,
 * exponent, hex or spaces; at most 2 decimals) below the ticketPrice column's limit. It is
 * parsed straight from the string into an exact Prisma.Decimal, never through a JS number.
 *
 * @param label - Human-readable parameter name, e.g. `Min price`.
 * @returns A zod schema producing a Prisma.Decimal.
 */
function queryPrice(label: string) {
  return singleQueryString(label).transform((value, ctx) => {
    const problem = !PRICE_PATTERN.test(value)
      ? `${label} must be a decimal number with at most 2 decimal places, e.g. 19.99`
      : new Prisma.Decimal(value).greaterThanOrEqualTo(EVENT_LIMITS.ticketPriceExclusiveMax)
        ? `${label} must be less than ${EVENT_LIMITS.ticketPriceExclusiveMax.toFixed()}`
        : undefined;
    if (problem !== undefined) {
      ctx.issues.push({ code: 'custom', message: problem, input: value });
      return z.NEVER;
    }
    return new Prisma.Decimal(value);
  });
}

/**
 * A query parameter that must be a single string. A repeated parameter (`?name=a&name=b`)
 * arrives as an array and is rejected with "<label> must be given only once".
 */
function singleQueryString(label: string): z.ZodString {
  return z.string({
    error: (issue) =>
      Array.isArray(issue.input) ? `${label} must be given only once` : `${label} must be a string`,
  });
}

/**
 * True unless both bounds are real Dates and from is later than to. zod still runs this
 * object refinement when a field's format check failed, and then hands over that field's raw
 * input (e.g. the string "tomorrow"), so only parsed Dates are compared; a bad from or to
 * gets its own format detail and nothing more.
 */
function fromNotAfterTo(query: { from?: unknown; to?: unknown }): boolean {
  return !(query.from instanceof Date && query.to instanceof Date) || query.from <= query.to;
}

/**
 * True unless both price bounds parsed to Decimals and minPrice is greater than maxPrice.
 * Like fromNotAfterTo, it ignores raw inputs of fields that failed their own checks, so a bad
 * bound gets only its own detail.
 */
function minPriceNotAboveMaxPrice(query: { minPrice?: unknown; maxPrice?: unknown }): boolean {
  return (
    !(query.minPrice instanceof Prisma.Decimal && query.maxPrice instanceof Prisma.Decimal) ||
    query.minPrice.lessThanOrEqualTo(query.maxPrice)
  );
}

/**
 * Query string of GET /api/events/search; unknown parameters are dropped. `from` may equal
 * `to`, but not be later (reported on `from`); likewise `minPrice` may equal `maxPrice`, but
 * not be greater (reported on `minPrice`).
 */
export const searchEventsQuerySchema = z
  .object({
    name: searchText('Name').optional(),
    venue: searchText('Venue').optional(),
    /** Exact, uppercase enum value as on create; anything else (repeats too) lists the values. */
    category: z.enum(Category, { error: categoryMessage }).optional(),
    /** Inclusive bounds on dateTime; the service still applies the upcoming cutoff. */
    from: queryDateTime('From').optional(),
    to: queryDateTime('To').optional(),
    /** Inclusive bounds on ticketPrice, as exact Decimals. */
    minPrice: queryPrice('Min price').optional(),
    maxPrice: queryPrice('Max price').optional(),
  })
  .refine(fromNotAfterTo, { error: 'From must not be later than To', path: ['from'] })
  .refine(minPriceNotAboveMaxPrice, {
    error: 'Min price must not be greater than Max price',
    path: ['minPrice'],
  });

/** The parsed search query, as validateQuery stores it in `res.locals.query`. */
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;

/**
 * Body of POST /api/events/:id/add-seats. Only checks that the body is a JSON object; `seats`
 * is passed through as is, even when missing (hence `.optional()`: zod 4 makes a bare
 * `unknown()` key required), since EventService owns the INVALID_SEATS rule. Unknown fields
 * are stripped.
 */
export const addSeatsSchema = z.object({ seats: z.unknown().optional() }, bodyMustBeObject);

/** The parsed body of POST /api/events/:id/add-seats. */
export type AddSeatsBody = z.infer<typeof addSeatsSchema>;
