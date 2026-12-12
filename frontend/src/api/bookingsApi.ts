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
export function createBookingsApi(http: AxiosInstance): BookingsApi {
  return {
    async book(eventId, tickets) {
      const response = await http.post<{ booking: Booking }>(
        `/events/${encodeURIComponent(eventId)}/book`,
        { tickets },
      );
      return response.data.booking;
    },
    async listMine() {
      const response = await http.get<{ bookings: MyBooking[] }>('/bookings/me');
      return response.data.bookings;
    },
    async cancel(bookingId) {
      const response = await http.post<{ booking: Booking }>(
        `/bookings/${encodeURIComponent(bookingId)}/cancel`,
      );
      return response.data.booking;
    },
  };
}
