import type { RequestHandler } from 'express';
import { unauthenticatedError } from '../errors/domainErrors';
import type { Booking } from '../generated/prisma/client';
import type { BookingWithEvent } from '../repositories/booking.repository';
import type { BookingService } from '../services/booking.service';
import type { BookTicketsBody } from '../validators/booking.schemas';

/** HTTP handlers for bookings. */
export interface BookingController {
  book: RequestHandler<{ id: string }>;
  listMine: RequestHandler;
  cancel: RequestHandler<{ id: string }>;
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
 * A booking in the caller's list: no userId (it is the caller), totalPrice as a number, and a
 * summary of the event.
 */
export type MyBookingResponse = Omit<BookingResponse, 'userId'> & {
  event: BookingWithEvent['event'];
};

/**
 * Converts a stored booking with its event summary to the shape of GET /api/bookings/me.
 * Fields are picked one by one, so nothing else (such as userId) can leak.
 *
 * @param booking - The stored booking with its event summary.
 * @returns The booking as listed to its owner.
 */
export function toMyBookingResponse(booking: BookingWithEvent): MyBookingResponse {
  const { id, eventId, tickets, totalPrice, status, bookedAt, cancelledAt, event } = booking;
  return {
    id,
    eventId,
    tickets,
    totalPrice: totalPrice.toNumber(),
    status,
    bookedAt,
    cancelledAt,
    event: {
      id: event.id,
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: event.dateTime,
    },
  };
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
    listMine: async (req, res) => {
      if (req.user === undefined) {
        throw unauthenticatedError();
      }
      const bookings = await bookingService.listForUser(req.user.id);
      res.status(200).json({ bookings: bookings.map(toMyBookingResponse) });
    },
    cancel: async (req, res) => {
      if (req.user === undefined) {
        throw unauthenticatedError();
      }
      const booking = await bookingService.cancel(req.user.id, req.params.id);
      res.status(200).json({ booking: toBookingResponse(booking) });
    },
  };
}
