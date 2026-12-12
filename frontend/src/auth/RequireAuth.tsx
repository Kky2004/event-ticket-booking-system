import type { ReactElement } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './authContext';

/** Router state the login page reads: where to return to, and why the user was sent there. */
export interface LoginRedirectState {
  from: { pathname: string; search: string };
  reason?: 'expired';
}

/**
 * Lets only logged-in users through to the nested routes. Anyone else goes to /login with
 * state { from } (the page they wanted) and, after a 401 or token expiry, reason 'expired'.
 *
 * @returns The nested routes (Outlet) or a redirect.
 */
export function RequireAuth(): ReactElement {
  const { user, endReason } = useAuth();
  const location = useLocation();
  if (user !== null) {
    return <Outlet />;
  }
  const state: LoginRedirectState = {
    from: { pathname: location.pathname, search: location.search },
  };
  if (endReason === 'expired') {
    state.reason = 'expired';
  }
  return <Navigate to="/login" replace state={state} />;
}
