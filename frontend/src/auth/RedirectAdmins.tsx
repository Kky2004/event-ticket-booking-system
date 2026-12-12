import type { ReactElement } from 'react';

/**
 * For the user area (/events, /bookings): an ADMIN is sent to the admin area instead; anyone
 * else sees the nested routes. Mount it inside RequireAuth.
 *
 * @returns The nested routes (Outlet) or a redirect.
 */
export function RedirectAdmins(): ReactElement {
  throw new Error('Not implemented');
}
