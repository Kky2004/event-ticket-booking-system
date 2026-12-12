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
}
