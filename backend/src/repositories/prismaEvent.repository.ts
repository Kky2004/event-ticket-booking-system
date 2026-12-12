import {
  eventCodeTakenError,
  eventHasBookingsError,
  eventNotFoundError,
  MAX_SEATS,
  seatsLimitExceededError,
} from '../errors/domainErrors';
import type { Event, Prisma, PrismaClient } from '../generated/prisma/client';
import type {
  EventChanges,
  EventRepository,
  EventSearchFilters,
  NewEvent,
} from './event.repository';
import { isForeignKeyViolationOn, isRecordNotFound, isUniqueViolationOn } from './prismaErrors';

/** EventRepository backed by PostgreSQL through Prisma. */
export class PrismaEventRepository implements EventRepository {
  /**
   * @param prisma - Connected Prisma client.
   */
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Stores a new event.
   *
   * @param data - The new event's fields.
   * @returns The stored event.
   * @throws {ConflictError} EVENT_CODE_TAKEN if the eventCode unique constraint is violated,
   *   e.g. when two creates for the same code race past the service's check.
   */
  async create(data: NewEvent): Promise<Event> {
    try {
      return await this.prisma.event.create({ data });
    } catch (error) {
      throw toDomainWriteError(error);
    }
  }

  /** @inheritdoc */
  findByCode(eventCode: string): Promise<Event | null> {
    return this.prisma.event.findUnique({ where: { eventCode } });
  }

  /** @inheritdoc */
  findUpcoming(after: Date): Promise<Event[]> {
    return this.prisma.event.findMany({
      where: { dateTime: { gt: after } },
      orderBy: [{ dateTime: 'asc' }, { eventCode: 'asc' }],
    });
  }

  /** @inheritdoc */
  search(filters: EventSearchFilters, after: Date): Promise<Event[]> {
    return this.prisma.event.findMany({
      where: { AND: [{ dateTime: { gt: after } }, ...toFilterConditions(filters)] },
      orderBy: [{ dateTime: 'asc' }, { eventCode: 'asc' }],
    });
  }

  /** @inheritdoc */
  findById(id: string): Promise<Event | null> {
    return this.prisma.event.findUnique({ where: { id } });
  }

  /**
   * Applies a partial update.
   *
   * @param id - Id of the event to change.
   * @param changes - Only the fields to change.
   * @returns The updated event.
   * @throws {NotFoundError} NOT_FOUND if the row does not exist (Prisma P2025), e.g. when it
   *   was deleted after the service's existence check.
   * @throws {ConflictError} EVENT_CODE_TAKEN if the eventCode unique constraint is violated,
   *   e.g. when two updates to the same new code race past the service's check.
   */
  async update(id: string, changes: EventChanges): Promise<Event> {
    try {
      return await this.prisma.event.update({ where: { id }, data: changes });
    } catch (error) {
      throw isRecordNotFound(error) ? eventNotFoundError() : toDomainWriteError(error);
    }
  }

  /**
   * Removes an event.
   *
   * @param id - Id of the event to remove.
   * @throws {NotFoundError} NOT_FOUND if the row does not exist (Prisma P2025), e.g. when it
   *   was deleted after the service's existence check.
   * @throws {ConflictError} EVENT_HAS_BOOKINGS if any booking (CONFIRMED or CANCELLED) still
   *   references the event: Prisma P2003 on Booking_eventId_fkey, a RestrictViolation
   *   (confirmed in a real run). Nothing is deleted. Other errors are rethrown.
   */
  async delete(id: string): Promise<void> {
    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw eventNotFoundError();
      }
      throw isForeignKeyViolationOn(error, 'Booking_eventId_fkey')
        ? eventHasBookingsError()
        : error;
    }
  }

  /**
   * Adds seats with one atomic, conditional statement: the increment happens in the database
   * (never read-then-write) and only while the total stays within MAX_SEATS, so concurrent
   * additions are never lost and can never pass the limit together. If it matches no row,
   * nothing is written and the event is looked up to tell a missing event from the limit.
   *
   * @param id - Id of the event.
   * @param seats - How many seats to add.
   * @returns The updated event, read right after the increment (so it may already include
   *   another admin's concurrent addition).
   * @throws {NotFoundError} NOT_FOUND if no event has that id.
   * @throws {BadRequestError} SEATS_LIMIT_EXCEEDED if the total would pass MAX_SEATS.
   */
  async addSeats(id: string, seats: number): Promise<Event> {
    const { count } = await this.prisma.event.updateMany({
      where: { id, seatsAvailable: { lte: MAX_SEATS - seats } },
      data: { seatsAvailable: { increment: seats } },
    });
    const event = await this.prisma.event.findUnique({ where: { id } });
    if (event === null) {
      throw eventNotFoundError();
    }
    if (count === 0) {
      throw seatsLimitExceededError();
    }
    return event;
  }
}

/**
 * Translates an error from an event write (create or update): a unique violation
 * on eventCode becomes the same EVENT_CODE_TAKEN error EventService throws; anything else is
 * returned unchanged so it surfaces as a 500.
 */
function toDomainWriteError(error: unknown): unknown {
  return isUniqueViolationOn(error, 'Event', 'eventCode') ? eventCodeTakenError() : error;
}

/**
 * Turns search filters into Prisma where-conditions, one per filter given; the caller combines
 * them with AND. name and venue become case-insensitive "contains" conditions on escaped text;
 * category is an exact match; from and to are inclusive dateTime bounds (gte / lte), ANDed with
 * the caller's strict `dateTime > after`; minPrice and maxPrice are inclusive ticketPrice bounds
 * compared as Decimals in the database.
 */
function toFilterConditions(filters: EventSearchFilters): Prisma.EventWhereInput[] {
  const conditions: Prisma.EventWhereInput[] = [];
  if (filters.name !== undefined) {
    conditions.push({ name: { contains: escapeLikePattern(filters.name), mode: 'insensitive' } });
  }
  if (filters.venue !== undefined) {
    conditions.push({ venue: { contains: escapeLikePattern(filters.venue), mode: 'insensitive' } });
  }
  if (filters.category !== undefined) {
    conditions.push({ category: filters.category });
  }
  if (filters.from !== undefined) {
    conditions.push({ dateTime: { gte: filters.from } });
  }
  if (filters.to !== undefined) {
    conditions.push({ dateTime: { lte: filters.to } });
  }
  if (filters.minPrice !== undefined) {
    conditions.push({ ticketPrice: { gte: filters.minPrice } });
  }
  if (filters.maxPrice !== undefined) {
    conditions.push({ ticketPrice: { lte: filters.maxPrice } });
  }
  return conditions;
}

/**
 * Escapes text for a Prisma `contains` filter so it matches literally. Prisma 7.10.1 passes
 * the text into an (I)LIKE pattern unescaped (confirmed in a real run): `%` and `_` act as
 * wildcards and `\` is PostgreSQL's default LIKE escape character. Each of the three is
 * prefixed with `\` in a single pass, so the added backslashes are not escaped again.
 */
function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}
