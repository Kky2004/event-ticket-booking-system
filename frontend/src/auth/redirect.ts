import type { Role } from '../api/types';
import { isRecord } from '../lib/guards';

/** Where to go after logging in when there is no usable `from`. */
export const DEFAULT_AFTER_LOGIN = '/events';

/** Where an ADMIN works: admins use only the admin area (a UI rule; the API does not enforce it). */
export const ADMIN_HOME = '/admin/events';

const AUTH_PAGES = new Set(['/login', '/register']);

/** The user area, which admins do not use. */
const USER_AREA = new Set(['/events', '/bookings']);

/**
 * Whether a path is in the user area (/events or /bookings, with or without a trailing slash).
 *
 * @param pathname - A path such as `/events`.
 * @returns True for the user area.
 */
export function isUserAreaPath(pathname: string): boolean {
  return USER_AREA.has(pathname.replace(/\/+$/, ''));
}

/**
 * The start page for a role: /admin/events for an ADMIN, /events for a USER.
 *
 * @param role - The signed-in user's role.
 * @returns The path.
 */
export function homeFor(role: Role): string {
  return role === 'ADMIN' ? ADMIN_HOME : DEFAULT_AFTER_LOGIN;
}

/**
 * Reads the page to return to after login from router state `{ from: { pathname, search } }`.
 * Only in-app paths are used (a single leading slash, not the login or register page);
 * anything else gives the role's start page. An ADMIN never returns to the user area
 * (/events, /bookings): they go to /admin/events instead.
 *
 * @param state - The login page's location state (untrusted).
 * @param role - The role of the user who just logged in (USER when not given).
 * @returns A path with its query string.
 */
export function redirectTarget(state: unknown, role: Role = 'USER'): string {
  const home = homeFor(role);
  if (!isRecord(state) || !isRecord(state.from)) {
    return home;
  }
  const { pathname, search } = state.from;
  if (
    typeof pathname !== 'string' ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    AUTH_PAGES.has(pathname) ||
    (role === 'ADMIN' && isUserAreaPath(pathname))
  ) {
    return home;
  }
  return typeof search === 'string' && search.startsWith('?') ? pathname + search : pathname;
}
