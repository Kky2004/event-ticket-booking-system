import type { Event } from '../../../src/generated/prisma/client';
import type {
  EventChanges,
  EventRepository,
  EventSearchFilters,
  NewEvent,
} from '../../../src/repositories/event.repository';

/**
 * EventRepository decorator that holds every findByCode() result until `parties` calls have
 * run, then releases them together. EventService creates only after its duplicate-code check,
 * so concurrent creates for one code all pass that check before any of them inserts, leaving
 * the database unique constraint as the only thing that can stop the duplicate.
 */
export class BarrierEventRepository implements EventRepository {
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly inner: EventRepository,
    private readonly parties: number,
  ) {}

  async findByCode(eventCode: string): Promise<Event | null> {
    const found = await this.inner.findByCode(eventCode);
    await new Promise<void>((release) => {
      this.waiting.push(release);
      if (this.waiting.length >= this.parties) {
        this.waiting.splice(0).forEach((releaseOne) => {
          releaseOne();
        });
      }
    });
    return found;
  }

  create(data: NewEvent): Promise<Event> {
    return this.inner.create(data);
  }

  findUpcoming(after: Date): Promise<Event[]> {
    return this.inner.findUpcoming(after);
  }

  search(filters: EventSearchFilters, after: Date): Promise<Event[]> {
    return this.inner.search(filters, after);
  }

  findById(id: string): Promise<Event | null> {
    return this.inner.findById(id);
  }

  update(id: string, changes: EventChanges): Promise<Event> {
    return this.inner.update(id, changes);
  }

  delete(id: string): Promise<void> {
    return this.inner.delete(id);
  }
}
