import { createContext, useContext } from 'react';
import type { LoginInput, User } from '../api/types';

/** Why the last session ended without the user logging out ('expired': 401 or token exp). */
export type SessionEndReason = 'expired';

/** What useAuth gives components. */
export interface AuthContextValue {
  /** The logged-in user, or null. */
  user: User | null;
  /** 'expired' after a 401 or the token's expiry; null otherwise (cleared by login/logout). */
  endReason: SessionEndReason | null;
  /**
   * Logs in through the API and saves the session.
   *
   * @returns The logged-in user.
   * @throws {ApiError} If the API rejects the credentials or cannot be reached.
   */
  login: (input: LoginInput) => Promise<User>;
  /** Clears the session. */
  logout: () => void;
}

/** Holds the auth state for the component tree; set by AuthProvider. */
export const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * The current user and the login/logout actions.
 *
 * @returns The value from the nearest AuthProvider.
 * @throws {Error} If there is no AuthProvider above.
 */
export function useAuth(): AuthContextValue {
  const auth = useContext(AuthContext);
  if (auth === null) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return auth;
}
