import axios, { AxiosHeaders, isAxiosError } from 'axios';
import type { AxiosAdapter, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type { TokenStorage } from '../auth/tokenStorage';
import { toApiError } from './apiError';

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
  /**
   * Called after a 401 has cleared the session (except for a failed login, and except when the
   * request was sent with another token than the current one).
   */
  onUnauthorized: () => void;
  /** Replaces the network layer; for tests. */
  adapter?: AxiosAdapter;
}

/**
 * Creates the one axios instance the app uses. It sends `Authorization: Bearer <token>` only
 * when a session exists and only to the API base URL, and every failure rejects with an
 * ApiError. A 401 ends the session only if the request carried the current token, so a late
 * answer to a request from before a re-login cannot log out the new session. Tokens are never
 * logged.
 *
 * @param options - Base URL, session access, the 401 callback and an optional adapter.
 * @returns The configured axios instance.
 */
export function createHttpClient(options: HttpClientOptions): AxiosInstance {
  const baseURL = options.baseURL ?? configuredBaseUrl();
  const client = axios.create({ baseURL, timeout: REQUEST_TIMEOUT_MS });
  if (options.adapter !== undefined) {
    client.defaults.adapter = options.adapter;
  }

  const bearerFor = (token: string | undefined): string | undefined =>
    token === undefined ? undefined : `Bearer ${token}`;

  client.interceptors.request.use((config) => {
    const authorization = bearerFor(options.session.load()?.token);
    if (authorization !== undefined && isApiRequest(client, config, baseURL)) {
      config.headers.set('Authorization', authorization);
    }
    return config;
  });

  client.interceptors.response.use(undefined, (error: unknown) => {
    const apiError = toApiError(error);
    const config = isAxiosError(error) ? error.config : undefined;
    if (
      apiError.status === 401 &&
      config !== undefined &&
      isApiRequest(client, config, baseURL) &&
      !isLoginRequest(client, config, baseURL) &&
      sentAuthorization(config) === bearerFor(options.session.load()?.token)
    ) {
      options.session.clear();
      options.onUnauthorized();
    }
    return Promise.reject(apiError);
  });

  return client;
}

/** The Authorization header a request was sent with, if any. */
function sentAuthorization(config: InternalAxiosRequestConfig): string | undefined {
  const value = AxiosHeaders.from(config.headers).get('Authorization');
  return typeof value === 'string' ? value : undefined;
}

/** VITE_API_BASE_URL if set and not empty, else the default. */
function configuredBaseUrl(): string {
  const fromEnv: unknown = import.meta.env.VITE_API_BASE_URL;
  return typeof fromEnv === 'string' && fromEnv !== '' ? fromEnv : DEFAULT_API_BASE_URL;
}

/**
 * Whether a request goes to the API: same origin as the base URL and a path equal to or under
 * the base path, after resolving `..` segments. Anything else must not receive the token.
 */
function isApiRequest(
  client: AxiosInstance,
  config: InternalAxiosRequestConfig,
  baseURL: string,
): boolean {
  return apiRelativePath(client, config, baseURL) !== null;
}

/**
 * POST <base>/auth/login, where a 401 means a wrong email or password rather than an expired
 * session.
 */
function isLoginRequest(
  client: AxiosInstance,
  config: InternalAxiosRequestConfig,
  baseURL: string,
): boolean {
  const apiPath = apiRelativePath(client, config, baseURL)?.replace(/\/+$/, '');
  return config.method?.toLowerCase() === 'post' && apiPath === '/auth/login';
}

/**
 * The request's path below the API base path ('' for the base itself), or null when the
 * request does not go to the API (other origin, or a path outside the base after resolving
 * `..` segments).
 */
function apiRelativePath(
  client: AxiosInstance,
  config: InternalAxiosRequestConfig,
  baseURL: string,
): string | null {
  const here = window.location.href;
  const target = new URL(client.getUri(config), here);
  const base = new URL(baseURL, here);
  const basePath = base.pathname.replace(/\/+$/, '');
  if (target.origin !== base.origin) {
    return null;
  }
  if (target.pathname === basePath) {
    return '';
  }
  return target.pathname.startsWith(`${basePath}/`) ? target.pathname.slice(basePath.length) : null;
}
