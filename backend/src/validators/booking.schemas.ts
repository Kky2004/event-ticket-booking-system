import { z } from 'zod';
import { bodyMustBeObject } from './common';

/**
 * Body of POST /api/events/:id/book. Only checks that the body is a JSON object; `tickets` is
 * passed through as is, even when missing (hence `.optional()`: zod 4 makes a bare
 * `unknown()` key required), since BookingService owns the INVALID_TICKETS rule. Unknown
 * fields are stripped.
 */
export const bookTicketsSchema = z.object({ tickets: z.unknown().optional() }, bodyMustBeObject);

/** The parsed body of POST /api/events/:id/book. */
export type BookTicketsBody = z.infer<typeof bookTicketsSchema>;

/** Route params of /api/bookings/:id/cancel. */
export const bookingIdParamsSchema = z.object({
  id: z.uuid({ error: 'Booking id must be a valid UUID' }),
});
