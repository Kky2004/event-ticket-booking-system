import type { ReactElement } from 'react';

/**
 * For the login and register pages: a logged-in user is sent on (to state.from or /events)
 * instead of seeing them again.
 *
 * @returns The nested routes (Outlet) or a redirect.
 */
export function PublicOnly(): ReactElement {
  throw new Error('Not implemented');
}
