import { eventDateNotInFutureError } from '../errors/domainErrors';
import { Prisma, type Event } from '../generated/prisma/client';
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
   * Creates an event that takes place in the future.
   *
   * @param input - The new event's fields; ticketPrice is converted to a Prisma.Decimal.
   * @returns The stored event.
   * @throws {ValidationError} VALIDATION_ERROR on `dateTime` if it is not after the current time.
   */
  async create(input: CreateEventInput): Promise<Event> {
    if (input.dateTime.getTime() <= this.clock.now().getTime()) {
      throw eventDateNotInFutureError();
    }
    return this.events.create({ ...input, ticketPrice: new Prisma.Decimal(input.ticketPrice) });
  }
}
