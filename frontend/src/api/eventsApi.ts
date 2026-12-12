import type { AxiosInstance } from 'axios';
import type { EventSearchQuery } from '../lib/searchQuery';
import type { Event, EventChanges, EventInput } from './types';

/** The event endpoints. Every method rejects with an ApiError on failure. */
export interface EventsApi {
  /** GET /events/search with only the filters that are set; upcoming events, soonest first. */
  search(query: EventSearchQuery): Promise<Event[]>;
  /** POST /events (admin). */
  create(input: EventInput): Promise<Event>;
  /** PUT /events/:id (admin): a partial update. */
  update(id: string, changes: EventChanges): Promise<Event>;
  /** DELETE /events/:id (admin). */
  remove(id: string): Promise<void>;
  /** POST /events/:id/add-seats (admin). */
  addSeats(id: string, seats: number): Promise<Event>;
}

/**
 * Creates the events API on top of the app's HTTP client.
 *
 * @param http - The client from createHttpClient.
 * @returns The events API.
 */
export function createEventsApi(_http: AxiosInstance): EventsApi {
  throw new Error('Not implemented');
}
