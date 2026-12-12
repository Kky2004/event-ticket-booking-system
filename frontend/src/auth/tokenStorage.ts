import type { User } from '../api/types';

/** localStorage key of the saved session. */
export const SESSION_STORAGE_KEY = 'etb.session';

/** A logged-in session: the access token and the user it belongs to. */
export interface Session {
  token: string;
  user: User;
}

/** Saves, loads and clears the session in browser storage. */
export interface TokenStorage {
  /** Saves the session; does nothing if storage is unavailable. */
  save(session: Session): void;
  /**
   * @returns The saved session, or null if there is none or it is corrupt, malformed or
   *   expired (such an entry is removed).
   */
  load(): Session | null;
  /** Removes the saved session; does nothing if storage is unavailable. */
  clear(): void;
}

/** Dependencies of a TokenStorage, replaceable in tests. */
export interface TokenStorageDeps {
  /** Returns the storage to use; may throw (e.g. private mode). Defaults to localStorage. */
  storage?: () => Storage;
  /** The current time. Defaults to the system clock. */
  now?: () => Date;
}

/**
 * Creates a TokenStorage that keeps the session as JSON under {@link SESSION_STORAGE_KEY}.
 * Every storage access is guarded, so a browser that blocks storage never crashes the app.
 *
 * @param deps - Storage and clock.
 * @returns The token storage.
 */
export function createTokenStorage(_deps: TokenStorageDeps = {}): TokenStorage {
  throw new Error('Not implemented');
}
