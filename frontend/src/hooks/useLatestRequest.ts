import { useCallback, useEffect, useMemo, useState } from 'react';
import { toApiError } from '../api/apiError';
import type { ApiError } from '../api/apiError';

/** Where a request stands. */
export type RequestState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: ApiError };

interface Attempt<T> {
  load: (() => Promise<T>) | null;
  count: number;
  /** True for refresh(): the last data from the same loader stays visible meanwhile. */
  keepPrevious: boolean;
}

type Settled<T> =
  | { attempt: Attempt<T>; status: 'success'; data: T }
  | { attempt: Attempt<T>; status: 'error'; error: ApiError };

/**
 * Runs `load` and keeps only the answer to the latest attempt: an answer to an older loader or
 * attempt (or one arriving after unmount) is ignored, so it never overwrites a newer one. A new
 * `load` function starts a new request, so pass a stable (memoised) one; null sends nothing and
 * gives the state 'idle'. Failures become ApiErrors.
 *
 * @param load - Starts the request, or null to send nothing.
 * @returns The current state; retry() loads again with a loading state, and refresh() loads
 *   again while the current data stays on screen.
 */
export function useLatestRequest<T>(load: (() => Promise<T>) | null): {
  state: RequestState<T>;
  retry: () => void;
  refresh: () => void;
} {
  const [counter, setCounter] = useState({ count: 0, keepPrevious: false });
  const attempt = useMemo<Attempt<T>>(() => ({ load, ...counter }), [load, counter]);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    if (attempt.load === null) {
      return undefined;
    }
    let current = true;
    attempt.load().then(
      (data) => {
        if (current) setSettled({ attempt, status: 'success', data });
      },
      (error: unknown) => {
        if (current) setSettled({ attempt, status: 'error', error: toApiError(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setCounter((value) => ({ count: value.count + 1, keepPrevious: false }));
  }, []);
  const refresh = useCallback(() => {
    setCounter((value) => ({ count: value.count + 1, keepPrevious: true }));
  }, []);

  let state: RequestState<T>;
  if (attempt.load === null) {
    state = { status: 'idle' };
  } else if (settled?.attempt !== attempt) {
    const keepShowing =
      attempt.keepPrevious &&
      settled?.status === 'success' &&
      settled.attempt.load === attempt.load;
    state = keepShowing ? { status: 'success', data: settled.data } : { status: 'loading' };
  } else if (settled.status === 'success') {
    state = { status: 'success', data: settled.data };
  } else {
    state = { status: 'error', error: settled.error };
  }
  return { state, retry, refresh };
}
