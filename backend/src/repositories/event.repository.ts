import type { Event, Prisma } from '../generated/prisma/client';
import type { Category } from '../generated/prisma/enums';

/** Data needed to create an event; id, createdAt and updatedAt come from the database. */
export interface NewEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  dateTime: Date;
  ticketPrice: Prisma.Decimal;
  seatsAvailable: number;
}

/** Fields an update may change; seatsAvailable only changes through add-seats and bookings. */
export type EventChanges = Partial<Omit<NewEvent, 'seatsAvailable'>>;

/**
 * Criteria for searching upcoming events. Every field is optional; `{}` means no filters.
 * Given fields are combined with AND.
 */
export interface EventSearchFilters {
  /** Case-insensitive substring of the event name; `%`, `_` and `\` match literally. */
  name?: string;
  /** Case-insensitive substring of the venue; `%`, `_` and `\` match literally. */
  venue?: string;
  /** Exact category. */
  category?: Category;
  /** Earliest dateTime, inclusive. The upcoming cutoff (strictly after now) still applies. */
  from?: Date;
  /** Latest dateTime, inclusive. */
  to?: Date;
  /** Lowest ticketPrice, inclusive (exact Decimal). */
  minPrice?: Prisma.Decimal;
  /** Highest ticketPrice, inclusive (exact Decimal). */
  maxPrice?: Prisma.Decimal;
}

/** Persistence operations the event service needs. */
export interface EventRepository {
  /**
   * @param data - The new event's fields.
   * @returns The stored event.
   */
  create(data: NewEvent): Promise<Event>;

  /**
   * @param eventCode - Unique event code to look up.
   * @returns The event with that code, or null if none exists.
   */
  findByCode(eventCode: string): Promise<Event | null>;

  /**
   * @param after - Only events whose dateTime is strictly after this instant are returned.
   * @returns Those events ordered by dateTime ascending, then eventCode ascending.
   */
  findUpcoming(after: Date): Promise<Event[]>;

  /**
   * @param filters - Criteria every returned event must match; `{}` matches all.
   * @param after - Only events whose dateTime is strictly after this instant are returned.
   * @returns The matching events ordered by dateTime ascending, then eventCode ascending.
   */
  search(filters: EventSearchFilters, after: Date): Promise<Event[]>;

  /**
   * @param id - Event id to look up.
   * @returns The event with that id, or null if none exists.
   */
  findById(id: string): Promise<Event | null>;

  /**
   * @param id - Id of the event to change.
   * @param changes - Only the fields to change.
   * @returns The updated event.
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   */
  update(id: string, changes: EventChanges): Promise<Event>;

  /**
   * @param id - Id of the event to remove.
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   */
  delete(id: string): Promise<void>;

  /**
   * Atomically adds seats to the event's seatsAvailable (a single increment, never
   * read-then-write), so concurrent additions are never lost.
   *
   * @param id - Id of the event.
   * @param seats - How many seats to add.
   * @returns The updated event.
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   */
  addSeats(id: string, seats: number): Promise<Event>;
}
