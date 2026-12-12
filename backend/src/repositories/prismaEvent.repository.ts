import { eventCodeTakenError } from '../errors/domainErrors';
import type { Event, PrismaClient } from '../generated/prisma/client';
import type { EventChanges, EventRepository, NewEvent } from './event.repository';
import { isUniqueViolationOn } from './prismaErrors';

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

  /** Not implemented yet (RED stub). */
  findById(_id: string): Promise<Event | null> {
    return Promise.reject(new Error(`Not implemented (${typeof this.prisma})`));
  }

  /** Not implemented yet (RED stub). */
  update(_id: string, _changes: EventChanges): Promise<Event> {
    return Promise.reject(new Error(`Not implemented (${typeof this.prisma})`));
  }
}

/**
 * Translates an error from an event write (create now, update in cycle 22): a unique violation
 * on eventCode becomes the same EVENT_CODE_TAKEN error EventService throws; anything else is
 * returned unchanged so it surfaces as a 500.
 */
function toDomainWriteError(error: unknown): unknown {
  return isUniqueViolationOn(error, 'Event', 'eventCode') ? eventCodeTakenError() : error;
}
