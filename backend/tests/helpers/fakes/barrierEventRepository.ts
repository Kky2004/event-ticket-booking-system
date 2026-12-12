import type { Event } from '../../../src/generated/prisma/client';
import type {
  EventChanges,
  EventRepository,
  EventSearchFilters,
  NewEvent,
} from '../../../src/repositories/event.repository';

/** The lookup a BarrierEventRepository holds back. */
export type BarrierLookup = 'findByCode' | 'findById';

/**
 * EventRepository decorator that holds every result of one lookup (`on`, findByCode by
 * default) until `parties` calls have run, then releases them together.
 * - findByCode: EventService creates only after its duplicate-code check, so concurrent
 *   creates for one code all pass that check before any of them inserts, leaving the database
 *   unique constraint as the only thing that can stop the duplicate.
 * - findById: BookingService checks seats on the event it read, so concurrent bookings all
 *   read the same seat count and pass that check before any of them writes, leaving the
 *   repository's conditional update as the only thing that can pick the winners.
 */
export class BarrierEventRepository implements EventRepository {
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly inner: EventRepository,
    private readonly parties: number,
    private readonly on: BarrierLookup = 'findByCode',
  ) {}

  async findByCode(eventCode: string): Promise<Event | null> {
    const found = await this.inner.findByCode(eventCode);
    if (this.on === 'findByCode') {
      await this.waitForAllParties();
    }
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

  async findById(id: string): Promise<Event | null> {
    const found = await this.inner.findById(id);
    if (this.on === 'findById') {
      await this.waitForAllParties();
    }
    return found;
  }

  update(id: string, changes: EventChanges): Promise<Event> {
    return this.inner.update(id, changes);
  }

  delete(id: string): Promise<void> {
    return this.inner.delete(id);
  }

  /** Resolves once `parties` callers are waiting, releasing them all together. */
  private waitForAllParties(): Promise<void> {
    return new Promise<void>((release) => {
      this.waiting.push(release);
      if (this.waiting.length >= this.parties) {
        this.waiting.splice(0).forEach((releaseOne) => {
          releaseOne();
        });
      }
    });
  }

  addSeats(id: string, seats: number): Promise<Event> {
    return this.inner.addSeats(id, seats);
  }
}
