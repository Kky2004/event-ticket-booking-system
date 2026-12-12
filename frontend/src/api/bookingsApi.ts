import type { AxiosInstance } from 'axios';
import type { Booking, MyBooking } from './types';

/** The booking endpoints. Every method rejects with an ApiError on failure. */
export interface BookingsApi {
  /** POST /events/:id/book with `{ tickets }`. */
  book(eventId: string, tickets: number): Promise<Booking>;
  /** GET /bookings/me: the caller's bookings, newest first. */
  listMine(): Promise<MyBooking[]>;
  /** POST /bookings/:id/cancel (no body). */
  cancel(bookingId: string): Promise<Booking>;
}

/**
 * Creates the bookings API on top of the app's HTTP client.
 *
 * @param http - The client from createHttpClient.
 * @returns The bookings API.
 */
export function createBookingsApi(_http: AxiosInstance): BookingsApi {
  throw new Error('Not implemented');
}
