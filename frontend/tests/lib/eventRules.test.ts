import { describe, expect, it, vi } from 'vitest';
import { bookBlockReason, hasStarted, isSoldOut } from '../../src/lib/eventRules';
import { makeEvent } from '../helpers/factories';

const START = '2026-12-20T14:00:00.000Z';
const startMs = Date.parse(START);
const ONE_SECOND_BEFORE = new Date(startMs - 1000);
const AT_START = new Date(startMs);
const ONE_HOUR_AFTER = new Date(startMs + 60 * 60 * 1000);

describe('isSoldOut', () => {
  it('is true only when no seats are left', () => {
    expect(isSoldOut(makeEvent({ seatsAvailable: 0 }))).toBe(true);
    expect(isSoldOut(makeEvent({ seatsAvailable: 1 }))).toBe(false);
    expect(isSoldOut(makeEvent({ seatsAvailable: 500 }))).toBe(false);
  });
});

describe('hasStarted', () => {
  const event = makeEvent({ dateTime: START });

  it('is false one second before the start', () => {
    expect(hasStarted(event, ONE_SECOND_BEFORE)).toBe(false);
  });

  it('is true exactly at the start (dateTime <= now, as the backend)', () => {
    expect(hasStarted(event, AT_START)).toBe(true);
  });

  it('is true after the start', () => {
    expect(hasStarted(event, ONE_HOUR_AFTER)).toBe(true);
  });

  it('compares instants, not local wall-clock text (offset in dateTime is honoured)', () => {
    // 19:30 in India is 14:00 UTC: the same instant as START.
    const sameInstant = makeEvent({ dateTime: '2026-12-20T19:30:00+05:30' });
    expect(hasStarted(sameInstant, ONE_SECOND_BEFORE)).toBe(false);
    expect(hasStarted(sameInstant, AT_START)).toBe(true);
  });

  it('uses the system clock when no time is given', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(ONE_SECOND_BEFORE);
    expect(hasStarted(event)).toBe(false);

    vi.setSystemTime(AT_START);
    expect(hasStarted(event)).toBe(true);
  });
});

describe('bookBlockReason', () => {
  it('is null for an upcoming event with seats', () => {
    expect(
      bookBlockReason(makeEvent({ dateTime: START, seatsAvailable: 3 }), ONE_SECOND_BEFORE),
    ).toBeNull();
  });

  it('is SOLD_OUT for an upcoming event with no seats', () => {
    expect(
      bookBlockReason(makeEvent({ dateTime: START, seatsAvailable: 0 }), ONE_SECOND_BEFORE),
    ).toBe('SOLD_OUT');
  });

  it('is STARTED for a started event with seats, from exactly the start time', () => {
    const event = makeEvent({ dateTime: START, seatsAvailable: 3 });
    expect(bookBlockReason(event, AT_START)).toBe('STARTED');
    expect(bookBlockReason(event, ONE_HOUR_AFTER)).toBe('STARTED');
  });

  it('reports STARTED, not SOLD_OUT, when the event has started and is sold out', () => {
    expect(bookBlockReason(makeEvent({ dateTime: START, seatsAvailable: 0 }), AT_START)).toBe(
      'STARTED',
    );
  });

  it('uses the system clock when no time is given', () => {
    const event = makeEvent({ dateTime: START, seatsAvailable: 3 });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(ONE_SECOND_BEFORE);
    expect(bookBlockReason(event)).toBeNull();

    vi.setSystemTime(AT_START);
    expect(bookBlockReason(event)).toBe('STARTED');
  });
});
