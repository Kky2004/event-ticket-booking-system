/**
 * Connects the HTTP client (which sees a 401) to the AuthProvider (which owns the session
 * state), without either importing the other.
 */
export interface UnauthorizedSignal {
  /** Tells every listener that the API rejected the session (401). */
  notify(): void;
  /**
   * @param listener - Called on every notify().
   * @returns A function that removes the listener.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * Creates an UnauthorizedSignal.
 *
 * @returns The signal.
 */
export function createUnauthorizedSignal(): UnauthorizedSignal {
  const listeners = new Set<() => void>();
  return {
    notify() {
      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
