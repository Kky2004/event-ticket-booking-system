import { z } from 'zod';
import { Prisma } from '../generated/prisma/client';
import { Category } from '../generated/prisma/enums';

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
const dateTimeFormatMessage =
  'Date and time must be an ISO 8601 date-time with seconds and a time zone offset, e.g. 2027-03-01T19:30:00Z';

/** Message for a missing field, or for one of the wrong JSON type. */
function typeError(label: string, expected: string) {
  return (issue: { input: unknown }) =>
    issue.input === undefined ? `${label} is required` : `${label} must be ${expected}`;
}

/** A required string, trimmed, non-empty and at most `maxLength` characters after trimming. */
function trimmedText(label: string, maxLength: number) {
  return z
    .string({ error: typeError(label, 'a string') })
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
  .number({ error: typeError('Ticket price', 'a number') })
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
  dateTime: z
    .string({ error: typeError('Date and time', 'a string') })
    .pipe(z.iso.datetime({ offset: true, error: dateTimeFormatMessage }))
    .transform((value) => new Date(value)),
  ticketPrice,
  seatsAvailable: z
    .number({ error: typeError('Seats available', 'a number') })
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
export const createEventSchema = z.object(eventFields, {
  error: 'Request body must be a JSON object',
});
