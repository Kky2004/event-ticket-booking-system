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
