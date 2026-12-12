import { useMemo } from 'react';
import { useApi } from '../api/apiContext';
import type { ApiError } from '../api/apiError';
import type { Event } from '../api/types';
import type { EventSearchQuery } from '../lib/searchQuery';
import { useLatestRequest } from './useLatestRequest';

/** Where a search stands. */
export type EventSearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; events: Event[] }
  | { status: 'error'; error: ApiError };

/**
 * Runs GET /events/search for a query through {@link useLatestRequest}, so only the answer to
 * the latest request is shown. Pass a stable (memoised) query; a new object starts a new
 * request. A null query (filters that are not valid) sends nothing and gives the state 'idle'.
 *
 * @param query - The API query, or null to send nothing.
 * @returns The current state; retry() runs the same query again with a loading state, and
 *   refresh() runs it again while the current results stay on screen (after a booking).
 */
export function useEventSearch(query: EventSearchQuery | null): {
  state: EventSearchState;
  retry: () => void;
  refresh: () => void;
} {
  const api = useApi();
  const load = useMemo(
    () => (query === null ? null : () => api.events.search(query)),
    [api, query],
  );
  const { state, retry, refresh } = useLatestRequest(load);
  const searchState: EventSearchState =
    state.status === 'success' ? { status: 'success', events: state.data } : state;
  return { state: searchState, retry, refresh };
}
