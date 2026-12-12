import { describe, expect, it, vi } from 'vitest';
import { canCancel } from '../../src/lib/bookingRules';
import { makeMyBooking } from '../helpers/factories';

const START = '2026-12-20T14:00:00.000Z';
const startMs = Date.parse(START);
const ONE_SECOND_BEFORE = new Date(startMs - 1000);
const AT_START = new Date(startMs);
const ONE_HOUR_AFTER = new Date(startMs + 60 * 60 * 1000);

function bookingFor(status: 'CONFIRMED' | 'CANCELLED') {
  const booking = makeMyBooking({ status });
  return { ...booking, event: { ...booking.event, dateTime: START } };
}

describe('canCancel', () => {
  it('allows a CONFIRMED booking up to one second before the event starts', () => {
    expect(canCancel(bookingFor('CONFIRMED'), ONE_SECOND_BEFORE)).toBe(true);
  });

  it('refuses a CONFIRMED booking exactly at the start (event dateTime > now is required)', () => {
    expect(canCancel(bookingFor('CONFIRMED'), AT_START)).toBe(false);
  });

  it('refuses a CONFIRMED booking after the start', () => {
    expect(canCancel(bookingFor('CONFIRMED'), ONE_HOUR_AFTER)).toBe(false);
  });

  it('refuses a CANCELLED booking, before or after the start', () => {
    expect(canCancel(bookingFor('CANCELLED'), ONE_SECOND_BEFORE)).toBe(false);
    expect(canCancel(bookingFor('CANCELLED'), ONE_HOUR_AFTER)).toBe(false);
  });

  it('uses the system clock when no time is given', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(ONE_SECOND_BEFORE);
    expect(canCancel(bookingFor('CONFIRMED'))).toBe(true);

    vi.setSystemTime(AT_START);
    expect(canCancel(bookingFor('CONFIRMED'))).toBe(false);
  });
});
