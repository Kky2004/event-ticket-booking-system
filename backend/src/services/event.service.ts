import {
  emptyEventCodeError,
  eventCodeTakenError,
  eventDateNotInFutureError,
} from '../errors/domainErrors';
import { Prisma, type Event } from '../generated/prisma/client';
import type { Category } from '../generated/prisma/enums';
import type { Clock } from '../lib/clock';
import type { EventRepository } from '../repositories/event.repository';
import { normalizeEventCode } from '../utils/normalizeEventCode';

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

/** Input for a partial event update: any create field except seatsAvailable. */
export type UpdateEventInput = Partial<Omit<CreateEventInput, 'seatsAvailable'>>;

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
   * Creates an event that takes place in the future and has a code no other event uses.
   * The code is normalised (trimmed, uppercased) before the uniqueness check and storage.
   * Input checks run before any lookup, so a request that is both invalid and a duplicate
   * gets the 400, not the 409.
   *
   * @param input - The new event's fields; ticketPrice is converted to a Prisma.Decimal.
   * @returns The stored event.
   * @throws {ValidationError} VALIDATION_ERROR on `eventCode` if it is empty after trimming,
   *   or on `dateTime` if it is not after the current time.
   * @throws {ConflictError} EVENT_CODE_TAKEN if another event already has that code.
   */
  async create(input: CreateEventInput): Promise<Event> {
    const eventCode = normalizeEventCode(input.eventCode);
    if (eventCode === '') {
      throw emptyEventCodeError();
    }
    if (input.dateTime.getTime() <= this.clock.now().getTime()) {
      throw eventDateNotInFutureError();
    }
    if (await this.events.findByCode(eventCode)) {
      throw eventCodeTakenError();
    }
    return this.events.create({
      ...input,
      eventCode,
      ticketPrice: new Prisma.Decimal(input.ticketPrice),
    });
  }

  /**
   * Lists events that have not started yet: dateTime strictly after the injected Clock's now.
   * Sold-out events are included.
   *
   * @returns The upcoming events ordered by dateTime ascending, then eventCode ascending.
   */
  listUpcoming(): Promise<Event[]> {
    return this.events.findUpcoming(this.clock.now());
  }

  /**
   * Not implemented yet (RED stub).
   *
   * @param _id - Id of the event to change.
   * @param _input - The fields to change.
   * @returns Never resolves successfully yet.
   */
  update(_id: string, _input: UpdateEventInput): Promise<Event> {
    return Promise.reject(new Error('Not implemented'));
  }
}
