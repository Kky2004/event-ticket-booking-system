import type { ReactElement, ReactNode } from 'react';
import type { TokenStorage } from './tokenStorage';
import type { UnauthorizedSignal } from './unauthorizedSignal';

/** setTimeout cannot wait longer than this (2^31 - 1 ms, about 24.8 days); longer waits are chained. */
export const MAX_TIMER_DELAY_MS = 2_147_483_647;

/** Props of AuthProvider. */
export interface AuthProviderProps {
  /** Where the session is saved. */
  storage: TokenStorage;
  /** Fired by the HTTP client on a 401; logs the user out with reason 'expired'. */
  unauthorized: UnauthorizedSignal;
  children: ReactNode;
}

/**
 * Owns the session: restores a saved one on load, logs in through useApi, logs out on request,
 * on a 401 and when the token expires.
 *
 * @param props - Storage, the 401 signal and the children.
 * @returns The provider.
 */
export function AuthProvider(_props: AuthProviderProps): ReactElement {
  throw new Error('Not implemented');
}
