import type { Booking } from '../../../src/generated/prisma/client';
import type {
  BookingRepository,
  BookingWithEvent,
  NewBooking,
} from '../../../src/repositories/booking.repository';

/**
 * BookingRepository decorator that holds every findById() result until `parties` calls have
 * run, then releases them together. BookingService checks the booking's status on what it
 * read, so concurrent cancels of one booking all pass that check before any of them writes,
 * leaving the repository's conditional update as the only thing that can stop the second.
 */
export class BarrierBookingRepository implements BookingRepository {
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly inner: BookingRepository,
    private readonly parties: number,
  ) {}

  async findById(id: string): Promise<Booking | null> {
    const found = await this.inner.findById(id);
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

  book(data: NewBooking): Promise<Booking> {
    return this.inner.book(data);
  }

  findByUser(userId: string): Promise<BookingWithEvent[]> {
    return this.inner.findByUser(userId);
  }

  cancel(bookingId: string, cancelledAt: Date): Promise<Booking> {
    return this.inner.cancel(bookingId, cancelledAt);
  }
}
