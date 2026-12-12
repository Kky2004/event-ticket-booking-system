import type { AxiosInstance } from 'axios';
import type { AuthApi } from './authApi';
import type { BookingsApi } from './bookingsApi';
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
export function createApi(_http: AxiosInstance): Api {
  throw new Error('Not implemented');
}
