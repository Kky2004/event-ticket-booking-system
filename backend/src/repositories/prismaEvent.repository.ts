import type { Event, PrismaClient } from '../generated/prisma/client';
import type { EventRepository, NewEvent } from './event.repository';

/** EventRepository backed by PostgreSQL through Prisma. Not implemented yet (RED stub). */
export class PrismaEventRepository implements EventRepository {
  /**
   * @param prisma - Connected Prisma client.
   */
  constructor(private readonly prisma: PrismaClient) {}

  /** Not implemented yet (RED stub). */
  create(_data: NewEvent): Promise<Event> {
    return Promise.reject(new Error(`Not implemented (${typeof this.prisma})`));
  }

  /** Not implemented yet (RED stub). */
  findByCode(_eventCode: string): Promise<Event | null> {
    return Promise.reject(new Error(`Not implemented (${typeof this.prisma})`));
  }
}
