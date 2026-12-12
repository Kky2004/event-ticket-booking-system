import type { ReactElement } from 'react';

/**
 * Lets only logged-in users through to the nested routes. Anyone else goes to /login with
 * state { from } (the page they wanted) and, after a 401 or token expiry, reason 'expired'.
 *
 * @returns The nested routes (Outlet) or a redirect.
 */
export function RequireAuth(): ReactElement {
  throw new Error('Not implemented');
}
