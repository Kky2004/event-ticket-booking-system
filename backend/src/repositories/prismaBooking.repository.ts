import type { Booking, PrismaClient } from '../generated/prisma/client';
import type { BookingRepository, NewBooking } from './booking.repository';

/** BookingRepository backed by PostgreSQL through Prisma. */
export class PrismaBookingRepository implements BookingRepository {
  /**
   * @param prisma - Connected Prisma client.
   */
  // RED stub: protected only until book() uses it (private makes tsc flag it unused).
  constructor(protected readonly prisma: PrismaClient) {}

  /**
   * Not implemented yet (RED stub).
   *
   * @param _data - The new booking's fields.
   * @returns Never resolves successfully yet.
   */
  book(_data: NewBooking): Promise<Booking> {
    return Promise.reject(new Error('Not implemented'));
  }
}
