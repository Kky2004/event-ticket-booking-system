import { describe, expect, it } from 'vitest';
import {
  EMPTY_EVENT_FORM,
  changedFields,
  checkSeatsToAdd,
  eventToFormValues,
  toEventInput,
  toLocalDateTimeInput,
  validateEventForm,
} from '../../src/lib/eventForm';
import type { EventFormValues } from '../../src/lib/eventForm';
import { makeEvent } from '../helpers/factories';

/** 2026-12-12 15:30 in Asia/Kolkata (the test time zone). */
const NOW = new Date('2026-12-12T10:00:00.000Z');

const valid: EventFormValues = {
  eventCode: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  dateTime: '2026-12-20T19:30',
  ticketPrice: '499.50',
  seatsAvailable: '100',
};

describe('validateEventForm', () => {
  it('accepts a valid form', () => {
    expect(validateEventForm(valid, { now: NOW, includeSeats: true })).toEqual({});
  });

  it('reports every missing field of the empty form', () => {
    expect(validateEventForm(EMPTY_EVENT_FORM, { now: NOW, includeSeats: true })).toEqual({
      eventCode: 'Event code is required',
      name: 'Name is required',
      venue: 'Venue is required',
      category: 'Category is required',
      dateTime: 'Date and time is required',
      ticketPrice: 'Ticket price is required',
      seatsAvailable: 'Seats available is required',
    });
  });

  it('skips seats when they are not part of the form (edit)', () => {
    expect(
      validateEventForm({ ...valid, seatsAvailable: 'x' }, { now: NOW, includeSeats: false }),
    ).toEqual({});
  });

  it('rejects a date and time that cannot be read', () => {
    expect(
      validateEventForm({ ...valid, dateTime: 'not a date' }, { now: NOW, includeSeats: true }),
    ).toEqual({ dateTime: 'Date and time must be a valid date and time' });
  });

  it('rejects exactly now and accepts one minute later', () => {
    const at = (dateTime: string) =>
      validateEventForm({ ...valid, dateTime }, { now: NOW, includeSeats: true }).dateTime;

    expect(at('2026-12-12T15:30')).toBe('Event date and time must be in the future');
    expect(at('2026-12-12T15:31')).toBeUndefined();
  });

  it('accepts a price of 0 and seats of 0', () => {
    expect(
      validateEventForm(
        { ...valid, ticketPrice: '0', seatsAvailable: '0' },
        { now: NOW, includeSeats: true },
      ),
    ).toEqual({});
  });
});

describe('toEventInput', () => {
  it('trims text and converts the date and numbers', () => {
    expect(toEventInput({ ...valid, name: '  Rock Night  ', ticketPrice: ' 499.5 ' })).toEqual({
      eventCode: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      dateTime: '2026-12-20T14:00:00.000Z',
      ticketPrice: 499.5,
      seatsAvailable: 100,
    });
  });

  it('refuses a form without a category (it must be validated first)', () => {
    expect(() => toEventInput({ ...valid, category: '' })).toThrow(RangeError);
  });
});

describe('toLocalDateTimeInput and eventToFormValues', () => {
  it('shows an instant in local time, to the minute, with padding', () => {
    expect(toLocalDateTimeInput('2027-01-02T03:04:59.000Z')).toBe('2027-01-02T08:34');
  });

  it('fills the edit form from an event, the price with 2 decimals', () => {
    const event = makeEvent({ ticketPrice: 7, seatsAvailable: 3 });

    expect(eventToFormValues(event)).toEqual({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: '2026-12-20T19:30',
      ticketPrice: '7.00',
      seatsAvailable: '3',
    });
  });
});

describe('changedFields', () => {
  const event = makeEvent({ ticketPrice: 499 });

  it('is empty for the unchanged form', () => {
    expect(changedFields(event, eventToFormValues(event))).toEqual({});
  });

  it('sends an emptied price, which the form checks reject before sending', () => {
    expect(changedFields(event, { ...eventToFormValues(event), ticketPrice: '' })).toEqual({
      ticketPrice: 0,
    });
  });

  it('keeps an unreadable date as typed, for the form checks to report', () => {
    expect(changedFields(event, { ...eventToFormValues(event), dateTime: 'soon' })).toEqual({
      dateTime: 'soon',
    });
  });

  it('ignores an empty category', () => {
    expect(changedFields(event, { ...eventToFormValues(event), category: '' })).toEqual({});
  });
});

describe('checkSeatsToAdd', () => {
  it.each([
    ['', 0, { error: 'Seats to add is required' }],
    ['0', 0, { error: 'Seats must be a whole number from 1 to 2147483647' }],
    ['1e3', 0, { error: 'Seats must be a whole number from 1 to 2147483647' }],
    [
      '1',
      2147483647,
      {
        error: 'Adding these seats would exceed the maximum number of seats for an event',
      },
    ],
    [' 25 ', 10, { seats: 25 }],
    ['2147483647', 0, { seats: 2147483647 }],
  ])('"%s" with %i seats -> %o', (value, current, expected) => {
    expect(checkSeatsToAdd(value, current)).toEqual(expected);
  });
});
