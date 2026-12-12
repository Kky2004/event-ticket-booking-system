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

/** A search request: the query and which attempt (Retry) it is. */
interface SearchRequest {
  query: EventSearchQuery | null;
  attempt: number;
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
 * @returns The current state and a retry function that runs the same query again.
 */
export function useEventSearch(query: EventSearchQuery | null): {
  state: EventSearchState;
  retry: () => void;
} {
  const api = useApi();
  const [attempt, setAttempt] = useState(0);
  const request = useMemo<SearchRequest>(() => ({ query, attempt }), [query, attempt]);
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
    setAttempt((value) => value + 1);
  }, []);

  let state: EventSearchState;
  if (request.query === null) {
    state = { status: 'idle' };
  } else if (result?.request !== request) {
    state = { status: 'loading' };
  } else if (result.status === 'success') {
    state = { status: 'success', events: result.events };
  } else {
    state = { status: 'error', error: result.error };
  }
  return { state, retry };
}
