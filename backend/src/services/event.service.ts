import type { Event, Prisma } from '../generated/prisma/client';
import type { Category } from '../generated/prisma/enums';
import type { Clock } from '../lib/clock';
import type { EventRepository } from '../repositories/event.repository';

/** Input for creating an event. The price is a decimal string or Decimal, never a JS float. */
export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  dateTime: Date;
  ticketPrice: string | Prisma.Decimal;
  seatsAvailable: number;
}

/** Event management use cases. */
export class EventService {
  /**
   * @param events - Where events are stored.
   * @param clock - Source of the current time for the "must be in the future" rule.
   */
  constructor(
    private readonly events: EventRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Not implemented yet (RED stub).
   *
   * @param _input - The new event's fields.
   * @returns Never resolves successfully yet.
   */
  create(_input: CreateEventInput): Promise<Event> {
    return Promise.reject(
      new Error(`Not implemented (${typeof this.events}, ${typeof this.clock})`),
    );
  }
}
