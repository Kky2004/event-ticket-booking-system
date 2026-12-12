import type { ReactElement } from 'react';

/**
 * Shown for any URL the app does not know.
 *
 * @returns The page.
 */
export function NotFoundPage(): ReactElement {
  throw new Error('Not implemented');
}
