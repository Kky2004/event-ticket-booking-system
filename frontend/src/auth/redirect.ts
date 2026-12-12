import type { Role } from '../api/types';
import { isRecord } from '../lib/guards';

/** Where to go after logging in when there is no usable `from`. */
export const DEFAULT_AFTER_LOGIN = '/events';

/** Where an ADMIN works: admins use only the admin area (a UI rule; the API does not enforce it). */
export const ADMIN_HOME = '/admin/events';

const AUTH_PAGES = new Set(['/login', '/register']);

/**
 * The start page for a role: /admin/events for an ADMIN, /events for a USER.
 *
 * @param _role - The signed-in user's role.
 * @returns The path.
 */
export function homeFor(_role: Role): string {
  throw new Error('Not implemented');
}

/**
 * Reads the page to return to after login from router state `{ from: { pathname, search } }`.
 * Only in-app paths are used (a single leading slash, not the login or register page);
 * anything else gives /events.
 *
 * @param state - The login page's location state (untrusted).
 * @param _role - The role of the user who just logged in (USER when not given).
 * @returns A path with its query string.
 */
export function redirectTarget(state: unknown, _role: Role = 'USER'): string {
  if (!isRecord(state) || !isRecord(state.from)) {
    return DEFAULT_AFTER_LOGIN;
  }
  const { pathname, search } = state.from;
  if (
    typeof pathname !== 'string' ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    AUTH_PAGES.has(pathname)
  ) {
    return DEFAULT_AFTER_LOGIN;
  }
  return typeof search === 'string' && search.startsWith('?') ? pathname + search : pathname;
}
