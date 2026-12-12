import type { Event } from '../api/types';

/** Why an event cannot be booked right now. */
export type BookBlockReason = 'SOLD_OUT' | 'STARTED';

/**
 * Whether no seats are left.
 *
 * @param event - The event.
 * @returns True when seatsAvailable is 0.
 */
export function isSoldOut(event: Pick<Event, 'seatsAvailable'>): boolean {
  return event.seatsAvailable === 0;
}

/**
 * Whether the event has started, using the backend's rule: started means dateTime <= now
 * (so exactly at the start time it has started).
 *
 * @param event - The event (dateTime as ISO 8601).
 * @param now - The current time; defaults to the system clock.
 * @returns True when the event's start time is now or in the past.
 */
export function hasStarted(event: Pick<Event, 'dateTime'>, now: Date = new Date()): boolean {
  return Date.parse(event.dateTime) <= now.getTime();
}

/**
 * Why the Book button must be disabled, if at all. A started event reports STARTED even when
 * it is also sold out, since booking it is impossible either way and the start is final.
 *
 * @param event - The event.
 * @param now - The current time; defaults to the system clock.
 * @returns 'STARTED', 'SOLD_OUT', or null when the event can be booked.
 */
export function bookBlockReason(
  event: Pick<Event, 'seatsAvailable' | 'dateTime'>,
  now: Date = new Date(),
): BookBlockReason | null {
  if (hasStarted(event, now)) {
    return 'STARTED';
  }
  return isSoldOut(event) ? 'SOLD_OUT' : null;
}
