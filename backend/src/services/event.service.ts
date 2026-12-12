import {
  emptyEventCodeError,
  eventCodeTakenError,
  eventDateNotInFutureError,
  eventNotFoundError,
  invalidSeatsError,
  MAX_SEATS,
  seatsLimitExceededError,
} from '../errors/domainErrors';
import { Prisma, type Event } from '../generated/prisma/client';
import type { Category } from '../generated/prisma/enums';
import type { Clock } from '../lib/clock';
import type {
  EventChanges,
  EventRepository,
  EventSearchFilters,
} from '../repositories/event.repository';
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
    this.assertInFuture(input.dateTime);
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
   * Searches events that have not started yet (dateTime strictly after the injected Clock's
   * now) and match every given filter. With no filters it returns the same list as
   * listUpcoming. Sold-out events are included.
   *
   * @param filters - Search criteria; `{}` means no filters.
   * @returns The matching events ordered by dateTime ascending, then eventCode ascending.
   */
  search(filters: EventSearchFilters): Promise<Event[]> {
    return this.events.search(filters, this.clock.now());
  }

  /**
   * Partially updates an event. Only the provided fields change; seatsAvailable is not
   * updatable here. Checks run in this order: existence (404), input rules (400), eventCode
   * conflict (409); nothing is written if any fails. Keeping the event's own code (in any
   * case or spacing) is not a conflict. Other fields of an event that has already started
   * may be edited.
   *
   * @param id - Id of the event to change.
   * @param input - The fields to change; a new eventCode is normalised, a new ticketPrice
   *   becomes a Prisma.Decimal.
   * @returns The updated event.
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   * @throws {ValidationError} VALIDATION_ERROR on `eventCode` if it is empty after trimming,
   *   or on `dateTime` if it is not after the current time.
   * @throws {ConflictError} EVENT_CODE_TAKEN if another event already has the new code.
   */
  async update(id: string, input: UpdateEventInput): Promise<Event> {
    const existing = await this.events.findById(id);
    if (existing === null) {
      throw eventNotFoundError();
    }
    const { eventCode, dateTime, ticketPrice, ...otherFields } = input;
    const changes: EventChanges = { ...otherFields };
    if (eventCode !== undefined) {
      changes.eventCode = normalizeEventCode(eventCode);
      if (changes.eventCode === '') {
        throw emptyEventCodeError();
      }
    }
    if (dateTime !== undefined) {
      this.assertInFuture(dateTime);
      changes.dateTime = dateTime;
    }
    if (ticketPrice !== undefined) {
      changes.ticketPrice = new Prisma.Decimal(ticketPrice);
    }
    if (changes.eventCode !== undefined && changes.eventCode !== existing.eventCode) {
      const holder = await this.events.findByCode(changes.eventCode);
      if (holder !== null && holder.id !== id) {
        throw eventCodeTakenError();
      }
    }
    return this.events.update(id, changes);
  }

  /**
   * Deletes an event. An event with any booking (CONFIRMED or CANCELLED) is not deleted; the
   * database's Restrict foreign key decides, so a booking created after the existence check
   * still blocks the delete.
   *
   * @param id - Id of the event to remove.
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   * @throws {ConflictError} EVENT_HAS_BOOKINGS if the event has bookings (from the repository).
   */
  async delete(id: string): Promise<void> {
    if ((await this.events.findById(id)) === null) {
      throw eventNotFoundError();
    }
    await this.events.delete(id);
  }

  /** Throws the dateTime ValidationError unless `dateTime` is strictly after now. */
  private assertInFuture(dateTime: Date): void {
    if (dateTime.getTime() <= this.clock.now().getTime()) {
      throw eventDateNotInFutureError();
    }
  }

  /**
   * Adds seats to an event through one atomic repository increment, so concurrent additions
   * are never lost. Events that have already started may get seats too (no rule forbids it).
   * Checks run in this order: seats format (400 INVALID_SEATS), event lookup (404), total
   * limit (400 SEATS_LIMIT_EXCEEDED). The repository checks the limit again at write time, so
   * losing a race to another admin gets the same SEATS_LIMIT_EXCEEDED.
   *
   * @param id - Id of the event.
   * @param seats - How many seats to add; checked at run time, since it may come from
   *   untyped JSON.
   * @returns The updated event; only seatsAvailable (and updatedAt) change.
   * @throws {BadRequestError} INVALID_SEATS unless seats is a whole number from 1 to
   *   MAX_SEATS.
   * @throws {NotFoundError} NOT_FOUND if no event has that id, when read or at write time.
   * @throws {BadRequestError} SEATS_LIMIT_EXCEEDED if the total would pass MAX_SEATS, when
   *   read or at write time.
   */
  async addSeats(id: string, seats: unknown): Promise<Event> {
    if (!isValidSeatCount(seats)) {
      throw invalidSeatsError();
    }
    const event = await this.events.findById(id);
    if (event === null) {
      throw eventNotFoundError();
    }
    if (event.seatsAvailable + seats > MAX_SEATS) {
      throw seatsLimitExceededError();
    }
    return this.events.addSeats(id, seats);
  }
}

/** True when `seats` is a whole number from 1 to MAX_SEATS (rejects NaN, Infinity, non-numbers). */
function isValidSeatCount(seats: unknown): seats is number {
  return typeof seats === 'number' && Number.isInteger(seats) && seats >= 1 && seats <= MAX_SEATS;
}
