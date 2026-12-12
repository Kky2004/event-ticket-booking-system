import {
  bookingAlreadyCancelledError,
  bookingNotFoundError,
  eventNotFoundError,
  insufficientSeatsError,
  unauthenticatedError,
} from '../errors/domainErrors';
import type { Booking, PrismaClient } from '../generated/prisma/client';
import { BookingStatus } from '../generated/prisma/enums';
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

  /** @inheritdoc */
  findById(id: string): Promise<Booking | null> {
    return this.prisma.booking.findUnique({ where: { id } });
  }

  /**
   * Cancels a booking and returns its seats in one transaction. The status change is a
   * conditional update (`status = CONFIRMED`), so of two concurrent cancels only one can
   * match; the seats are incremented only when it did, so they are returned exactly once.
   * If it matches no row, nothing is written and the booking is looked up to tell a missing
   * booking from an already cancelled one.
   *
   * @param bookingId - Id of the booking to cancel.
   * @param cancelledAt - When it was cancelled.
   * @returns The updated booking.
   * @throws {NotFoundError} NOT_FOUND "Booking not found" if the booking does not exist.
   * @throws {ConflictError} BOOKING_ALREADY_CANCELLED if it is already cancelled.
   */
  cancel(bookingId: string, cancelledAt: Date): Promise<Booking> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id: bookingId, status: BookingStatus.CONFIRMED },
        data: { status: BookingStatus.CANCELLED, cancelledAt },
      });
      if (count === 0) {
        const existing = await tx.booking.findUnique({ where: { id: bookingId } });
        throw existing === null ? bookingNotFoundError() : bookingAlreadyCancelledError();
      }
      const cancelled = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
      await tx.event.update({
        where: { id: cancelled.eventId },
        data: { seatsAvailable: { increment: cancelled.tickets } },
      });
      return cancelled;
    });
  }
}
