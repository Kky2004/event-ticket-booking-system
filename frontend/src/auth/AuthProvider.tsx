import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { useApi } from '../api/apiContext';
import type { LoginInput, User } from '../api/types';
import { AuthContext } from './authContext';
import type { AuthContextValue, SessionEndReason } from './authContext';
import { readExpiry } from './jwt';
import type { Session, TokenStorage } from './tokenStorage';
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
export function AuthProvider({ storage, unauthorized, children }: AuthProviderProps): ReactElement {
  const api = useApi();
  const [session, setSession] = useState<Session | null>(() => storage.load());
  const [endReason, setEndReason] = useState<SessionEndReason | null>(null);
  const sessionRef = useRef(session);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const endSession = useCallback(
    (reason: SessionEndReason | null) => {
      storage.clear();
      sessionRef.current = null;
      setSession(null);
      setEndReason(reason);
    },
    [storage],
  );

  useEffect(
    () =>
      unauthorized.subscribe(() => {
        if (sessionRef.current !== null) {
          endSession('expired');
        }
      }),
    [unauthorized, endSession],
  );

  useEffect(() => {
    const expiry = session === null ? null : readExpiry(session.token);
    if (expiry === null) {
      return undefined;
    }
    // setTimeout overflows above MAX_TIMER_DELAY_MS, so a long wait is split into steps.
    const delayUntilExpiry = (): number =>
      Math.min(Math.max(expiry.getTime() - Date.now(), 0), MAX_TIMER_DELAY_MS);
    const waitForExpiry = (): void => {
      if (expiry.getTime() <= Date.now()) {
        endSession('expired');
        return;
      }
      timer = setTimeout(waitForExpiry, delayUntilExpiry());
    };
    let timer = setTimeout(waitForExpiry, delayUntilExpiry());
    return () => {
      clearTimeout(timer);
    };
  }, [session, endSession]);

  const login = useCallback(
    async (input: LoginInput): Promise<User> => {
      const result = await api.auth.login(input);
      const next: Session = { token: result.token, user: result.user };
      storage.save(next);
      sessionRef.current = next;
      setSession(next);
      setEndReason(null);
      return next.user;
    },
    [api, storage],
  );

  const logout = useCallback(() => {
    endSession(null);
  }, [endSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ user: session?.user ?? null, endReason, login, logout }),
    [session, endReason, login, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
