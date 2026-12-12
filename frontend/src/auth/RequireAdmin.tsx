import type { ReactElement } from 'react';
import { Outlet } from 'react-router-dom';
import { ForbiddenPage } from '../pages/ForbiddenPage';
import { useAuth } from './authContext';

/**
 * Lets only ADMIN users through to the nested routes. A logged-in USER sees the Forbidden
 * page at the same URL (no redirect, so no loop). Mount it inside RequireAuth. The backend
 * still checks the role on every admin request; this only decides what is shown.
 *
 * @returns The nested routes (Outlet) or the Forbidden page.
 */
export function RequireAdmin(): ReactElement {
  const { user } = useAuth();
  return user?.role === 'ADMIN' ? <Outlet /> : <ForbiddenPage />;
}
