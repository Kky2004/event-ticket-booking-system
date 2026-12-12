import type { ReactElement } from 'react';

/**
 * Lets only ADMIN users through to the nested routes. A logged-in USER sees the Forbidden
 * page at the same URL (no redirect, so no loop). Mount it inside RequireAuth.
 *
 * @returns The nested routes (Outlet) or a redirect.
 */
export function RequireAdmin(): ReactElement {
  throw new Error('Not implemented');
}
