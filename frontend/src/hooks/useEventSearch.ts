import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApi } from '../api/apiContext';
import { toApiError } from '../api/apiError';
import type { ApiError } from '../api/apiError';
import type { Event } from '../api/types';
import type { EventSearchQuery } from '../lib/searchQuery';

/** Where a search stands. */
export type EventSearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; events: Event[] }
  | { status: 'error'; error: ApiError };

/** A search request: the query, which attempt it is, and whether to keep showing old results. */
interface SearchRequest {
  query: EventSearchQuery | null;
  attempt: number;
  /** True for refresh(): the last results for the same query stay visible meanwhile. */
  keepPrevious: boolean;
}

type SearchResult =
  | { request: SearchRequest; status: 'success'; events: Event[] }
  | { request: SearchRequest; status: 'error'; error: ApiError };

/**
 * Runs GET /events/search for a query and keeps only the answer to the latest request: a
 * response to an older query (or arriving after unmount) is ignored, so it never overwrites a
 * newer one. Pass a stable (memoised) query; a new object starts a new request. A null query
 * (filters that are not valid) sends nothing and gives the state 'idle'.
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
  const [attempt, setAttempt] = useState({ count: 0, keepPrevious: false });
  const request = useMemo<SearchRequest>(
    () => ({ query, attempt: attempt.count, keepPrevious: attempt.keepPrevious }),
    [query, attempt],
  );
  const [result, setResult] = useState<SearchResult | null>(null);

  useEffect(() => {
    if (request.query === null) {
      return undefined;
    }
    let current = true;
    api.events.search(request.query).then(
      (events) => {
        if (current) setResult({ request, status: 'success', events });
      },
      (error: unknown) => {
        if (current) setResult({ request, status: 'error', error: toApiError(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [api, request]);

  const retry = useCallback(() => {
    setAttempt((value) => ({ count: value.count + 1, keepPrevious: false }));
  }, []);
  const refresh = useCallback(() => {
    setAttempt((value) => ({ count: value.count + 1, keepPrevious: true }));
  }, []);

  let state: EventSearchState;
  if (request.query === null) {
    state = { status: 'idle' };
  } else if (result?.request !== request) {
    const keepShowing =
      request.keepPrevious &&
      result?.status === 'success' &&
      result.request.query === request.query;
    state = keepShowing ? { status: 'success', events: result.events } : { status: 'loading' };
  } else if (result.status === 'success') {
    state = { status: 'success', events: result.events };
  } else {
    state = { status: 'error', error: result.error };
  }
  return { state, retry, refresh };
}
