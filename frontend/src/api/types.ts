/*
 * Shapes the backend API sends, as JSON (dates are ISO 8601 strings, prices are numbers).
 * Mirrors backend/src/controllers/*.controller.ts response types.
 */

/** Every event category, in the order the UI lists them. */
export const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'] as const;

/** An event category. */
export type Category = (typeof CATEGORIES)[number];

/** Every user role. */
export const ROLES = ['USER', 'ADMIN'] as const;

/** A user's role: USER books tickets, ADMIN also manages events. */
export type Role = (typeof ROLES)[number];

/** A user as the auth endpoints return them (never the password hash). */
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
}

/** A booking's state. */
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

/** An event as returned by the events endpoints. */
export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  /** Start time, ISO 8601 (UTC). */
  dateTime: string;
  /** Price of one ticket, at most 2 decimals. */
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

/** The part of an event that GET /api/bookings/me includes with each booking. */
export type EventSummary = Pick<
  Event,
  'id' | 'eventCode' | 'name' | 'venue' | 'category' | 'dateTime'
>;

/** A booking as listed by GET /api/bookings/me. */
export interface MyBooking {
  id: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  event: EventSummary;
}

/** A booking as returned by booking and cancelling (POST /events/:id/book, /bookings/:id/cancel). */
export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  /** ticketPrice at booking time × tickets, at most 2 decimals. */
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

/** Body of POST /api/auth/register. */
export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

/** Body of POST /api/auth/login. */
export interface LoginInput {
  email: string;
  password: string;
}

/** Response of POST /api/auth/login. */
export interface LoginResult {
  token: string;
  user: User;
}

/** Body of POST /api/events (admin). */
export interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  /** ISO 8601 with an offset, e.g. `2027-06-20T18:30:00.000Z`; must be in the future. */
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

/** Body of PUT /api/events/:id (admin): any create field except seatsAvailable. */
export type EventChanges = Partial<Omit<EventInput, 'seatsAvailable'>>;
