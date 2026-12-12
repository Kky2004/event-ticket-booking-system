import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { BookingController } from '../controllers/booking.controller';
import { validate, validateParams } from '../middleware/validate';
import { bookingIdParamsSchema, bookTicketsSchema } from '../validators/booking.schemas';
import { eventIdParamsSchema } from '../validators/event.schemas';

/**
 * Creates the bookings router, for any authenticated user (USER or ADMIN):
 * - `POST /events/:id/book`: authenticate (401) -> event id format (400) -> body is an object
 *   (400) -> controller, where BookingService checks tickets, the event and seats.
 * - `GET /bookings/me`: authenticate (401) -> controller; lists the caller's own bookings.
 * - `POST /bookings/:id/cancel`: authenticate (401) -> booking id format (400) -> controller,
 *   where BookingService checks existence, owner, status and start time.
 *
 * @param controller - Booking HTTP handlers.
 * @param authenticate - Middleware that requires a valid access token and sets `req.user`.
 * @returns The router, to be mounted at `/api`.
 */
export function createBookingRouter(
  controller: BookingController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.post(
    '/events/:id/book',
    authenticate,
    validateParams(eventIdParamsSchema),
    validate(bookTicketsSchema),
    controller.book,
  );
  router.get('/bookings/me', authenticate, controller.listMine);
  router.post(
    '/bookings/:id/cancel',
    authenticate,
    validateParams(bookingIdParamsSchema),
    controller.cancel,
  );
  return router;
}
