import type { BookingStatus, EventSummary } from '../api/types';
import { hasStarted } from './eventRules';

/**
 * Whether the owner may cancel a booking, using the backend's rules: only a CONFIRMED booking,
 * and only while its event has not started (event dateTime > now).
 *
 * @param booking - The booking's status and its event's start time.
 * @param now - The current time; defaults to the system clock.
 * @returns True when the Cancel button should be offered.
 */
export function canCancel(
  booking: { status: BookingStatus; event: Pick<EventSummary, 'dateTime'> },
  now: Date = new Date(),
): boolean {
  return booking.status === 'CONFIRMED' && !hasStarted(booking.event, now);
}

const WHOLE_NUMBER = /^\d+$/;

/** A ticket count as typed: the number when valid, otherwise the reason it is not. */
export type TicketCount = { valid: true; tickets: number } | { valid: false; error: string };

/**
 * Checks a typed ticket count with the backend's rule: a whole number from 1 to the seats
 * available. Anything else (empty, decimals, signs, text, too many) is rejected with a message.
 *
 * @param text - The field's value.
 * @param seatsAvailable - Seats left for the event.
 * @returns The count, or the error to show.
 */
export function parseTicketCount(text: string, seatsAvailable: number): TicketCount {
  const value = text.trim();
  if (value === '') {
    return { valid: false, error: 'Enter the number of tickets' };
  }
  if (!WHOLE_NUMBER.test(value)) {
    return { valid: false, error: 'Enter a whole number of tickets' };
  }
  const tickets = Number(value);
  if (tickets < 1) {
    return { valid: false, error: 'Choose at least 1 ticket' };
  }
  if (tickets > seatsAvailable) {
    return { valid: false, error: `Only ${seatsLeftText(seatsAvailable)}` };
  }
  return { valid: true, tickets };
}

/**
 * "1 seat left" or "N seats left".
 *
 * @param seats - Seats left.
 * @returns The phrase.
 */
export function seatsLeftText(seats: number): string {
  return seats === 1 ? '1 seat left' : `${String(seats)} seats left`;
}
