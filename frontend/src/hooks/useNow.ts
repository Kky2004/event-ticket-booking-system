/** How often useNow re-renders: often enough that a card flips to "Event started" quickly. */
export const NOW_REFRESH_MS = 30_000;

/**
 * The current time, refreshed every `intervalMs`, so time-based UI (an event that has started)
 * updates without a reload.
 *
 * @param _intervalMs - How often to refresh; defaults to {@link NOW_REFRESH_MS}.
 * @returns The current time.
 */
export function useNow(_intervalMs: number = NOW_REFRESH_MS): Date {
  throw new Error('Not implemented');
}
