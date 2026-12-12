import { z } from 'zod';
import { Category } from '../generated/prisma/enums';

/**
 * Body of POST /api/events, parsed into a CreateEventInput: dateTime becomes a Date and
 * the JSON-number ticketPrice becomes its decimal string (e.g. 49.99 -> "49.99"), so the
 * service builds the Prisma.Decimal from text, never from float arithmetic.
 * Only the shape is checked here; business rules (future date, unique code) live in EventService.
 */
export const createEventSchema = z.object({
  eventCode: z.string(),
  name: z.string(),
  venue: z.string(),
  category: z.enum(Category),
  dateTime: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  ticketPrice: z.number().transform((value) => String(value)),
  seatsAvailable: z.number().int(),
});
