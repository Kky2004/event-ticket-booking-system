import { ROLES } from '../api/types';
import type { Role, User } from '../api/types';
import { isRecord } from '../lib/guards';
import { readExpiry } from './jwt';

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
export function createTokenStorage(deps: TokenStorageDeps = {}): TokenStorage {
  const getStorage = deps.storage ?? ((): Storage => window.localStorage);
  const now = deps.now ?? ((): Date => new Date());

  /** Runs a storage action; any failure (blocked storage, quota) gives the fallback. */
  function withStorage<T>(action: (storage: Storage) => T, fallback: T): T {
    try {
      return action(getStorage());
    } catch {
      return fallback;
    }
  }

  function clear(): void {
    withStorage((storage) => {
      storage.removeItem(SESSION_STORAGE_KEY);
    }, undefined);
  }

  return {
    save(session) {
      withStorage((storage) => {
        storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      }, undefined);
    },
    load() {
      const raw = withStorage((storage) => storage.getItem(SESSION_STORAGE_KEY), null);
      if (raw === null) {
        return null;
      }
      const session = parseSession(raw);
      const expiry = session === null ? null : readExpiry(session.token);
      if (session === null || expiry === null || expiry.getTime() <= now().getTime()) {
        clear();
        return null;
      }
      return session;
    },
    clear,
  };
}

/** Parses a saved session, or returns null if the text is not a well-formed session. */
function parseSession(raw: string): Session | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || typeof value.token !== 'string' || value.token === '') {
    return null;
  }
  const user = parseUser(value.user);
  return user === null ? null : { token: value.token, user };
}

function parseUser(value: unknown): User | null {
  if (!isRecord(value)) {
    return null;
  }
  const { id, email, name, role, createdAt } = value;
  if (
    typeof id !== 'string' ||
    typeof email !== 'string' ||
    typeof name !== 'string' ||
    typeof createdAt !== 'string' ||
    !isRole(role)
  ) {
    return null;
  }
  return { id, email, name, role, createdAt };
}

function isRole(value: unknown): value is Role {
  return ROLES.some((role) => role === value);
}
