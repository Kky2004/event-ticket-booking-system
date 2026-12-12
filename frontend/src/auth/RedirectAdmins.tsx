import type { ReactElement } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './authContext';
import { ADMIN_HOME } from './redirect';

/**
 * For the user area (/events, /bookings): an ADMIN is sent to the admin area instead; anyone
 * else sees the nested routes. Mount it inside RequireAuth. This is a UI rule only: the API
 * still lets any logged-in user book.
 *
 * @returns The nested routes (Outlet) or a redirect.
 */
export function RedirectAdmins(): ReactElement {
  const { user } = useAuth();
  return user?.role === 'ADMIN' ? <Navigate to={ADMIN_HOME} replace /> : <Outlet />;
}
