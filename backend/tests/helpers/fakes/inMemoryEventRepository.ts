import { randomUUID } from 'node:crypto';
import { eventNotFoundError, seatsLimitExceededError } from '../../../src/errors/domainErrors';
import type { Event } from '../../../src/generated/prisma/client';
import type {
  EventChanges,
  EventRepository,
  EventSearchFilters,
  NewEvent,
} from '../../../src/repositories/event.repository';

/** Maximum of the seatsAvailable column (PostgreSQL int4). */
const SEATS_COLUMN_MAX = 2147483647;

/** Test double for EventRepository that keeps events in an array (unit tests only). */
export class InMemoryEventRepository implements EventRepository {
  readonly events: Event[] = [];

  create(data: NewEvent): Promise<Event> {
    const now = new Date();
    const event: Event = { id: randomUUID(), createdAt: now, updatedAt: now, ...data };
    this.events.push(event);
    return Promise.resolve(event);
  }

  findByCode(eventCode: string): Promise<Event | null> {
    return Promise.resolve(this.events.find((event) => event.eventCode === eventCode) ?? null);
  }

  /** Same contract as the Prisma query: dateTime strictly after `after`, by dateTime then code. */
  findUpcoming(after: Date): Promise<Event[]> {
    return Promise.resolve(this.upcomingSorted(after));
  }

  /**
   * Same contract as the Prisma search: upcoming events, sorted, narrowed by every given
   * filter. name and venue are case-insensitive substring matches with no wildcards; category
   * is an exact match; from and to are inclusive bounds on dateTime, on top of the strict
   * "after" cutoff; minPrice and maxPrice are inclusive bounds on ticketPrice, compared as
   * Decimals.
   */
  search(filters: EventSearchFilters, after: Date): Promise<Event[]> {
    const matches = this.upcomingSorted(after).filter(
      (event) =>
        containsIgnoringCase(event.name, filters.name) &&
        containsIgnoringCase(event.venue, filters.venue) &&
        (filters.category === undefined || event.category === filters.category) &&
        (filters.from === undefined || event.dateTime.getTime() >= filters.from.getTime()) &&
        (filters.to === undefined || event.dateTime.getTime() <= filters.to.getTime()) &&
        (filters.minPrice === undefined || event.ticketPrice.gte(filters.minPrice)) &&
        (filters.maxPrice === undefined || event.ticketPrice.lte(filters.maxPrice)),
    );
    return Promise.resolve(matches);
  }

  findById(id: string): Promise<Event | null> {
    return Promise.resolve(this.events.find((event) => event.id === id) ?? null);
  }

  /** Applies only the given fields and bumps updatedAt; rejects for an unknown id. */
  update(id: string, changes: EventChanges): Promise<Event> {
    const index = this.events.findIndex((event) => event.id === id);
    const current = this.events[index];
    if (current === undefined) {
      return Promise.reject(new Error(`fake: no event with id ${id}`));
    }
    const updated: Event = { ...current, ...changes, updatedAt: new Date() };
    this.events[index] = updated;
    return Promise.resolve(updated);
  }

  /** Events with dateTime strictly after `after`, by dateTime then eventCode. */
  private upcomingSorted(after: Date): Event[] {
    return this.events
      .filter((event) => event.dateTime.getTime() > after.getTime())
      .sort(
        (a, b) =>
          a.dateTime.getTime() - b.dateTime.getTime() ||
          (a.eventCode < b.eventCode ? -1 : a.eventCode > b.eventCode ? 1 : 0),
      );
  }

  /** Removes the event; rejects for an unknown id. */
  delete(id: string): Promise<void> {
    const index = this.events.findIndex((event) => event.id === id);
    if (index === -1) {
      return Promise.reject(new Error(`fake: no event with id ${id}`));
    }
    this.events.splice(index, 1);
    return Promise.resolve();
  }

  /**
   * Same contract as the Prisma version: one synchronous increment (atomic), bumping
   * updatedAt; rejects with nothing changed: eventNotFoundError() for an unknown (e.g. just
   * deleted) event, seatsLimitExceededError() if the total would pass 2147483647 at write time.
   */
  addSeats(id: string, seats: number): Promise<Event> {
    const index = this.events.findIndex((event) => event.id === id);
    const current = this.events[index];
    if (current === undefined) {
      return Promise.reject(eventNotFoundError());
    }
    if (current.seatsAvailable + seats > SEATS_COLUMN_MAX) {
      return Promise.reject(seatsLimitExceededError());
    }
    const updated: Event = {
      ...current,
      seatsAvailable: current.seatsAvailable + seats,
      updatedAt: new Date(),
    };
    this.events[index] = updated;
    return Promise.resolve(updated);
  }
}

/** True when `needle` is absent, or `haystack` contains it ignoring case (no wildcards). */
function containsIgnoringCase(haystack: string, needle: string | undefined): boolean {
  return needle === undefined || haystack.toLowerCase().includes(needle.toLowerCase());
}
