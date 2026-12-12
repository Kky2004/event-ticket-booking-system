import type { AxiosAdapter, AxiosInstance } from 'axios';
import type { TokenStorage } from '../auth/tokenStorage';

/** Where the API lives when VITE_API_BASE_URL is not set (Vite proxies it in development). */
export const DEFAULT_API_BASE_URL = '/api';

/** Give up on a request after this long; the user sees a network error. */
export const REQUEST_TIMEOUT_MS = 15_000;

/** Settings and collaborators of the HTTP client. */
export interface HttpClientOptions {
  /** The API base URL. Defaults to VITE_API_BASE_URL, else {@link DEFAULT_API_BASE_URL}. */
  baseURL?: string;
  /** Where the current session (token) is read from and cleared. */
  session: Pick<TokenStorage, 'load' | 'clear'>;
  /** Called after a 401 has cleared the session (except for a failed login). */
  onUnauthorized: () => void;
  /** Replaces the network layer; for tests. */
  adapter?: AxiosAdapter;
}

/**
 * Creates the one axios instance the app uses. It sends `Authorization: Bearer <token>` only
 * when a session exists and only to the API base URL, and every failure rejects with an
 * ApiError. Tokens are never logged.
 *
 * @param options - Base URL, session access, the 401 callback and an optional adapter.
 * @returns The configured axios instance.
 */
export function createHttpClient(_options: HttpClientOptions): AxiosInstance {
  throw new Error('Not implemented');
}
