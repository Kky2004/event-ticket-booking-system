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
export function createEventsApi(http: AxiosInstance): EventsApi {
  return {
    async search(query) {
      const response = await http.get<{ events: Event[] }>('/events/search', {
        params: onlySetParams(query),
      });
      return response.data.events;
    },
    async create(input) {
      const response = await http.post<{ event: Event }>('/events', input);
      return response.data.event;
    },
    async update(id, changes) {
      const response = await http.put<{ event: Event }>(eventPath(id), changes);
      return response.data.event;
    },
    async remove(id) {
      await http.delete(eventPath(id));
    },
    async addSeats(id, seats) {
      const response = await http.post<{ event: Event }>(`${eventPath(id)}/add-seats`, { seats });
      return response.data.event;
    },
  };
}

function eventPath(id: string): string {
  return `/events/${encodeURIComponent(id)}`;
}

/** The query without undefined or empty values, so only real filters reach the URL. */
function onlySetParams(query: EventSearchQuery): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === 'string' && value !== '') {
      params[key] = value;
    }
  }
  return params;
}
