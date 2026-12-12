import {
  eventNotFoundError,
  insufficientSeatsError,
  unauthenticatedError,
} from '../errors/domainErrors';
import type { Booking, PrismaClient } from '../generated/prisma/client';
import type { BookingRepository, BookingWithEvent, NewBooking } from './booking.repository';
import { isForeignKeyViolationOn } from './prismaErrors';

/** BookingRepository backed by PostgreSQL through Prisma. */
export class PrismaBookingRepository implements BookingRepository {
  /**
   * @param prisma - Connected Prisma client.
   */
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Takes the seats and stores a CONFIRMED booking in one transaction. The seat decrement is
   * a conditional update (`seatsAvailable >= tickets`), so concurrent bookings can never push
   * seats below zero; if it matches no row, nothing is written and the event is looked up to
   * tell a missing event from too few seats.
   *
   * @param data - The new booking's fields.
   * @returns The stored booking.
   * @throws {NotFoundError} NOT_FOUND if the event does not exist.
   * @throws {BadRequestError} INSUFFICIENT_SEATS if fewer than `tickets` seats are left.
   * @throws {UnauthorizedError} UNAUTHORIZED if the user does not exist (a valid token for a
   *   deleted user: Prisma P2003 on Booking_userId_fkey); the seat change is rolled back.
   */
  async book(data: NewBooking): Promise<Booking> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.event.updateMany({
          where: { id: data.eventId, seatsAvailable: { gte: data.tickets } },
          data: { seatsAvailable: { decrement: data.tickets } },
        });
        if (count === 0) {
          const exists = await tx.event.findUnique({ where: { id: data.eventId } });
          throw exists === null ? eventNotFoundError() : insufficientSeatsError();
        }
        return tx.booking.create({ data });
      });
    } catch (error) {
      throw isForeignKeyViolationOn(error, 'Booking_userId_fkey') ? unauthenticatedError() : error;
    }
  }

  /** @inheritdoc */
  findByUser(userId: string): Promise<BookingWithEvent[]> {
    return this.prisma.booking.findMany({
      where: { userId },
      include: {
        event: {
          select: {
            id: true,
            eventCode: true,
            name: true,
            venue: true,
            category: true,
            dateTime: true,
          },
        },
      },
      orderBy: [{ bookedAt: 'desc' }, { id: 'asc' }],
    });
  }

  /**
   * Not implemented yet (RED stub; the Prisma version comes with cycle 44).
   *
   * @param _id - Booking id to look up.
   * @returns Never resolves successfully yet.
   */
  findById(_id: string): Promise<Booking | null> {
    return Promise.reject(new Error('Not implemented'));
  }

  /**
   * Not implemented yet (RED stub; the Prisma version comes with cycle 44).
   *
   * @param _bookingId - Id of the booking to cancel.
   * @param _cancelledAt - When it was cancelled.
   * @returns Never resolves successfully yet.
   */
  cancel(_bookingId: string, _cancelledAt: Date): Promise<Booking> {
    return Promise.reject(new Error('Not implemented'));
  }
}
