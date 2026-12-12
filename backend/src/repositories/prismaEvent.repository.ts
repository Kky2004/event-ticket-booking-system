import type { Event, PrismaClient } from '../generated/prisma/client';
import type { EventRepository, NewEvent } from './event.repository';

/** EventRepository backed by PostgreSQL through Prisma. */
export class PrismaEventRepository implements EventRepository {
  /**
   * @param prisma - Connected Prisma client.
   */
  constructor(private readonly prisma: PrismaClient) {}

  /** @inheritdoc */
  create(data: NewEvent): Promise<Event> {
    return this.prisma.event.create({ data });
  }

  /** @inheritdoc */
  findByCode(eventCode: string): Promise<Event | null> {
    return this.prisma.event.findUnique({ where: { eventCode } });
  }
}
