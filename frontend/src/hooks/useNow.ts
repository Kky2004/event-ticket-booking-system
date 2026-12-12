import { useEffect, useState } from 'react';

/** How often useNow re-renders: often enough that a card flips to "Event started" quickly. */
export const NOW_REFRESH_MS = 30_000;

/**
 * The current time, refreshed every `intervalMs`, so time-based UI (an event that has started)
 * updates without a reload.
 *
 * @param intervalMs - How often to refresh; defaults to {@link NOW_REFRESH_MS}.
 * @returns The current time.
 */
export function useNow(intervalMs: number = NOW_REFRESH_MS): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}
