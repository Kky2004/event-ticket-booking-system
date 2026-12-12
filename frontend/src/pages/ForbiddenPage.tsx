import type { ReactElement } from 'react';

/**
 * Shown at an admin-only URL to a logged-in user without the ADMIN role.
 *
 * @returns The page.
 */
export function ForbiddenPage(): ReactElement {
  throw new Error('Not implemented');
}
