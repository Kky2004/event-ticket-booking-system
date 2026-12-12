/** Source of the current time, injected so time-dependent code is deterministic in tests. */
export interface Clock {
  /** @returns The current instant. */
  now(): Date;
}

/** Clock backed by the system time. */
export const systemClock: Clock = { now: () => new Date() };
