import { randomUUID } from 'node:crypto';
import type { Event } from '../../../src/generated/prisma/client';
import type {
  EventChanges,
  EventRepository,
  NewEvent,
} from '../../../src/repositories/event.repository';

/** Test double for EventRepository that keeps events in an array (unit tests only). */
export class InMemoryEventRepository implements EventRepository {
  readonly events: Event[] = [];

  create(data: NewEvent): Promise<Event> {
    const now = new Date();
    const event: Event = { id: randomUUID(), createdAt: now, updatedAt: now, ...data };
    this.events.push(event);
    return Promise.resolve(event);
  }

  findByCode(eventCode: string): Promise<Event | null> {
    return Promise.resolve(this.events.find((event) => event.eventCode === eventCode) ?? null);
  }

  /** Same contract as the Prisma query: dateTime strictly after `after`, by dateTime then code. */
  findUpcoming(after: Date): Promise<Event[]> {
    const upcoming = this.events
      .filter((event) => event.dateTime.getTime() > after.getTime())
      .sort(
        (a, b) =>
          a.dateTime.getTime() - b.dateTime.getTime() ||
          (a.eventCode < b.eventCode ? -1 : a.eventCode > b.eventCode ? 1 : 0),
      );
    return Promise.resolve(upcoming);
  }

  findById(id: string): Promise<Event | null> {
    return Promise.resolve(this.events.find((event) => event.id === id) ?? null);
  }

  /** Applies only the given fields and bumps updatedAt; rejects for an unknown id. */
  update(id: string, changes: EventChanges): Promise<Event> {
    const index = this.events.findIndex((event) => event.id === id);
    const current = this.events[index];
    if (current === undefined) {
      return Promise.reject(new Error(`fake: no event with id ${id}`));
    }
    const updated: Event = { ...current, ...changes, updatedAt: new Date() };
    this.events[index] = updated;
    return Promise.resolve(updated);
  }

  /** Removes the event; rejects for an unknown id. */
  delete(id: string): Promise<void> {
    const index = this.events.findIndex((event) => event.id === id);
    if (index === -1) {
      return Promise.reject(new Error(`fake: no event with id ${id}`));
    }
    this.events.splice(index, 1);
    return Promise.resolve();
  }
}
