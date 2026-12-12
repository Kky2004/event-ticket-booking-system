import type { ReactElement } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './authContext';
import { redirectTarget } from './redirect';

/**
 * For the login and register pages: a logged-in user is sent on (to state.from or their
 * start page; an ADMIN never to the user area) instead of seeing them again. It uses the same target as the login page, so both agree
 * right after a login.
 *
 * @returns The nested routes (Outlet) or a redirect.
 */
export function PublicOnly(): ReactElement {
  const { user } = useAuth();
  const location = useLocation();
  return user === null ? (
    <Outlet />
  ) : (
    <Navigate to={redirectTarget(location.state, user.role)} replace />
  );
}
