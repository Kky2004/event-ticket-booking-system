import { isRecord } from '../lib/guards';

/** Where to go after logging in when there is no usable `from`. */
export const DEFAULT_AFTER_LOGIN = '/events';

const AUTH_PAGES = new Set(['/login', '/register']);

/**
 * Reads the page to return to after login from router state `{ from: { pathname, search } }`.
 * Only in-app paths are used (a single leading slash, not the login or register page);
 * anything else gives /events.
 *
 * @param state - The login page's location state (untrusted).
 * @returns A path with its query string.
 */
export function redirectTarget(state: unknown): string {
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
