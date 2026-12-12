import type { Category, Event, EventChanges, EventInput } from '../api/types';

/**
 * The event form's values, as typed: every field is a string ('' = empty). dateTime is a
 * `datetime-local` value (`yyyy-mm-ddThh:mm`, local time).
 */
export interface EventFormValues {
  eventCode: string;
  name: string;
  venue: string;
  category: Category | '';
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: string;
}

/** A field of the event form. */
export type EventFormField = keyof EventFormValues;

/** One message per invalid field. */
export type EventFormErrors = Partial<Record<EventFormField, string>>;

/** Every event form field, in form order (also the API's field names). */
export const EVENT_FORM_FIELDS: readonly EventFormField[] = [
  'eventCode',
  'name',
  'venue',
  'category',
  'dateTime',
  'ticketPrice',
  'seatsAvailable',
];

/** The create form with nothing filled in. */
export const EMPTY_EVENT_FORM: Readonly<EventFormValues> = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  dateTime: '',
  ticketPrice: '',
  seatsAvailable: '',
};

/** The backend's limits (backend/src/validators/event.schemas.ts). */
export const EVENT_LIMITS = {
  eventCodeMaxLength: 50,
  nameMaxLength: 200,
  venueMaxLength: 200,
  /** Prices must be below this (Decimal(10,2) column). */
  ticketPriceExclusiveMax: 100_000_000,
  /** The seatsAvailable column is a 32-bit integer. */
  seatsAvailableMax: 2_147_483_647,
} as const;

const PRICE_PATTERN = /^(\d+)(\.\d{1,2})?$/;
const WHOLE_NUMBER = /^\d+$/;

/** Options of validateEventForm. */
export interface EventFormCheckOptions {
  /** The current time, for the "must be in the future" rule. */
  now: Date;
  /** Whether seatsAvailable is part of the form (create only). */
  includeSeats: boolean;
}

/**
 * Checks the event form with the backend's rules and messages: every field required (text
 * trimmed), code at most 50 and name and venue at most 200 characters, a price with at most 2
 * decimals below 100,000,000, seats a whole number up to 2,147,483,647, and a date and time in
 * the future.
 *
 * @param values - The form's values.
 * @param options - The current time and whether seats are checked.
 * @returns The error for each invalid field; empty when valid.
 */
export function validateEventForm(
  values: EventFormValues,
  options: EventFormCheckOptions,
): EventFormErrors {
  const errors: EventFormErrors = {};
  const text = (field: 'eventCode' | 'name' | 'venue', label: string, max: number) => {
    const value = values[field].trim();
    if (value === '') {
      errors[field] = `${label} is required`;
    } else if (value.length > max) {
      errors[field] = `${label} must be at most ${String(max)} characters`;
    }
  };
  text('eventCode', 'Event code', EVENT_LIMITS.eventCodeMaxLength);
  text('name', 'Name', EVENT_LIMITS.nameMaxLength);
  text('venue', 'Venue', EVENT_LIMITS.venueMaxLength);

  if (values.category === '') {
    errors.category = 'Category is required';
  }

  const dateTime = dateTimeError(values.dateTime, options.now);
  if (dateTime !== undefined) {
    errors.dateTime = dateTime;
  }

  const price = priceError(values.ticketPrice.trim());
  if (price !== undefined) {
    errors.ticketPrice = price;
  }

  if (options.includeSeats) {
    const seats = seatsError(values.seatsAvailable.trim());
    if (seats !== undefined) {
      errors.seatsAvailable = seats;
    }
  }
  return errors;
}

/**
 * Builds the create request from a valid form: text trimmed, the local date and time as an
 * ISO 8601 instant, price and seats as numbers.
 *
 * @param values - Values that passed {@link validateEventForm}.
 * @returns The body of POST /api/events.
 */
export function toEventInput(values: EventFormValues): EventInput {
  if (values.category === '') {
    throw new RangeError('Category is required');
  }
  return {
    eventCode: values.eventCode.trim(),
    name: values.name.trim(),
    venue: values.venue.trim(),
    category: values.category,
    dateTime: new Date(values.dateTime).toISOString(),
    ticketPrice: Number(values.ticketPrice.trim()),
    seatsAvailable: Number(values.seatsAvailable.trim()),
  };
}

function dateTimeError(value: string, now: Date): string | undefined {
  if (value === '') {
    return 'Date and time is required';
  }
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) {
    return 'Date and time must be a valid date and time';
  }
  return time > now.getTime() ? undefined : 'Event date and time must be in the future';
}

function priceError(value: string): string | undefined {
  if (value === '') {
    return 'Ticket price is required';
  }
  const match = PRICE_PATTERN.exec(value);
  if (match === null) {
    return 'Ticket price must be a number with at most 2 decimal places, e.g. 19.99';
  }
  const whole = Number(match[1]);
  return whole >= EVENT_LIMITS.ticketPriceExclusiveMax
    ? `Ticket price must be less than ${String(EVENT_LIMITS.ticketPriceExclusiveMax)}`
    : undefined;
}

function seatsError(value: string): string | undefined {
  if (value === '') {
    return 'Seats available is required';
  }
  if (!WHOLE_NUMBER.test(value)) {
    return 'Seats available must be a whole number';
  }
  return Number(value) > EVENT_LIMITS.seatsAvailableMax
    ? `Seats available must be at most ${String(EVENT_LIMITS.seatsAvailableMax)}`
    : undefined;
}

/**
 * The value for a `datetime-local` input showing an instant in the local time zone, to the
 * minute (e.g. 2026-12-20T14:00:00Z in Asia/Kolkata gives "2026-12-20T19:30").
 *
 * @param iso - An ISO 8601 instant.
 * @returns `yyyy-mm-ddThh:mm`.
 */
export function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/**
 * The edit form's starting values for an event (price with 2 decimals).
 *
 * @param event - The event as listed.
 * @returns The form values.
 */
export function eventToFormValues(event: Event): EventFormValues {
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    dateTime: toLocalDateTimeInput(event.dateTime),
    ticketPrice: event.ticketPrice.toFixed(2),
    seatsAvailable: String(event.seatsAvailable),
  };
}

/**
 * The fields the edit form really changes, as the update request expects them: text compared
 * after trimming, the price as a number, the date and time to the minute shown. Seats are
 * never included (they change only through add-seats and bookings).
 *
 * @param event - The event being edited.
 * @param values - The form's values.
 * @returns Only the changed fields; empty when nothing changed.
 */
export function changedFields(event: Event, values: EventFormValues): EventChanges {
  const changes: EventChanges = {};
  for (const field of ['eventCode', 'name', 'venue'] as const) {
    const value = values[field].trim();
    if (value !== event[field]) {
      changes[field] = value;
    }
  }
  if (values.category !== '' && values.category !== event.category) {
    changes.category = values.category;
  }
  if (values.dateTime !== toLocalDateTimeInput(event.dateTime)) {
    const time = new Date(values.dateTime);
    changes.dateTime = Number.isNaN(time.getTime()) ? values.dateTime : time.toISOString();
  }
  const price = values.ticketPrice.trim();
  if (Number(price) !== event.ticketPrice || price === '') {
    changes.ticketPrice = Number(price);
  }
  return changes;
}

/** The result of checking "Seats to add": the number, or why it is not valid. */
export type SeatsToAddCheck = { seats: number } | { error: string };

/**
 * Checks the number of seats to add like the backend: a whole number from 1 to 2,147,483,647,
 * and the event's new total must not go past 2,147,483,647.
 *
 * @param value - The typed value.
 * @param seatsAvailable - The event's current seats.
 * @returns The number to send, or the error message.
 */
export function checkSeatsToAdd(value: string, seatsAvailable: number): SeatsToAddCheck {
  const trimmed = value.trim();
  if (trimmed === '') {
    return { error: 'Seats to add is required' };
  }
  const seats = Number(trimmed);
  if (!WHOLE_NUMBER.test(trimmed) || seats < 1 || seats > EVENT_LIMITS.seatsAvailableMax) {
    return {
      error: `Seats must be a whole number from 1 to ${String(EVENT_LIMITS.seatsAvailableMax)}`,
    };
  }
  if (seatsAvailable + seats > EVENT_LIMITS.seatsAvailableMax) {
    return { error: 'Adding these seats would exceed the maximum number of seats for an event' };
  }
  return { seats };
}
