import type { RequestHandler } from 'express';
import { unauthenticatedError } from '../errors/domainErrors';
import type { Booking } from '../generated/prisma/client';
import type { BookingService } from '../services/booking.service';
import type { BookTicketsBody } from '../validators/booking.schemas';

/** HTTP handlers for bookings. */
export interface BookingController {
  book: RequestHandler<{ id: string }>;
}

/** A booking as exposed by the API: totalPrice is a JSON number instead of a Decimal string. */
export type BookingResponse = Omit<Booking, 'totalPrice'> & { totalPrice: number };

/**
 * Converts a stored booking to its API shape.
 *
 * @param booking - The stored booking.
 * @returns The booking with totalPrice as a number (exact for Decimal(10,2) values).
 */
export function toBookingResponse(booking: Booking): BookingResponse {
  return { ...booking, totalPrice: booking.totalPrice.toNumber() };
}

/**
 * Creates the booking controller. Routes run authenticate first, so `req.user` is set; the
 * body has been checked to be an object by validate(bookTicketsSchema).
 *
 * @param bookingService - Booking use cases.
 * @returns Express handlers for the booking routes.
 */
export function createBookingController(bookingService: BookingService): BookingController {
  return {
    book: async (req, res) => {
      if (req.user === undefined) {
        throw unauthenticatedError();
      }
      const { tickets } = req.body as BookTicketsBody;
      const booking = await bookingService.book({
        userId: req.user.id,
        eventId: req.params.id,
        tickets,
      });
      res.status(201).json({ booking: toBookingResponse(booking) });
    },
  };
}
