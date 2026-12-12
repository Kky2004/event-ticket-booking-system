import type { AxiosInstance } from 'axios';
import { createAuthApi } from './authApi';
import type { AuthApi } from './authApi';
import { createBookingsApi } from './bookingsApi';
import type { BookingsApi } from './bookingsApi';
import { createEventsApi } from './eventsApi';
import type { EventsApi } from './eventsApi';

/** Everything the UI can ask the backend, grouped by area; components get it via context. */
export interface Api {
  auth: AuthApi;
  events: EventsApi;
  bookings: BookingsApi;
}

/**
 * Builds the whole API on one HTTP client.
 *
 * @param http - The client from createHttpClient.
 * @returns The API.
 */
export function createApi(http: AxiosInstance): Api {
  return {
    auth: createAuthApi(http),
    events: createEventsApi(http),
    bookings: createBookingsApi(http),
  };
}
