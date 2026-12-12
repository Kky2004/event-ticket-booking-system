import { eventCodeTakenError, eventNotFoundError } from '../errors/domainErrors';
import type { Event, Prisma, PrismaClient } from '../generated/prisma/client';
import type {
  EventChanges,
  EventRepository,
  EventSearchFilters,
  NewEvent,
} from './event.repository';
import { isRecordNotFound, isUniqueViolationOn } from './prismaErrors';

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
   *   was deleted after the service's existence check. Other errors are rethrown.
   */
  async delete(id: string): Promise<void> {
    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (error) {
      throw isRecordNotFound(error) ? eventNotFoundError() : error;
    }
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
 * Turns search filters into Prisma where-conditions, one per filter given; they are combined
 * with AND by the caller. No filters exist yet, so this returns none; each search cycle adds
 * the condition for its filter here.
 */
function toFilterConditions(_filters: EventSearchFilters): Prisma.EventWhereInput[] {
  return [];
}
