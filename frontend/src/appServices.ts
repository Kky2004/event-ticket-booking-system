import type { AxiosAdapter } from 'axios';
import { createApi } from './api/api';
import type { Api } from './api/api';
import { createHttpClient } from './api/httpClient';
import { createTokenStorage } from './auth/tokenStorage';
import type { TokenStorage } from './auth/tokenStorage';
import { createUnauthorizedSignal } from './auth/unauthorizedSignal';
import type { UnauthorizedSignal } from './auth/unauthorizedSignal';

/** The objects the app shares: the API, the session storage and the 401 signal. */
export interface AppServices {
  api: Api;
  storage: TokenStorage;
  unauthorized: UnauthorizedSignal;
}

/** Options of createAppServices. */
export interface AppServicesOptions {
  /** Replaces the network layer; for tests. */
  adapter?: AxiosAdapter;
  /** The API base URL; defaults to VITE_API_BASE_URL, else /api. */
  baseURL?: string;
}

/**
 * Builds the app's services and connects them: the HTTP client reads the token from the same
 * storage the AuthProvider uses, and a 401 notifies the signal the AuthProvider listens to.
 *
 * @param options - An optional axios adapter (tests) and base URL.
 * @returns The services for ApiProvider and AuthProvider.
 */
export function createAppServices(options: AppServicesOptions = {}): AppServices {
  const storage = createTokenStorage();
  const unauthorized = createUnauthorizedSignal();
  const http = createHttpClient({
    ...options,
    session: storage,
    onUnauthorized: () => {
      unauthorized.notify();
    },
  });
  return { api: createApi(http), storage, unauthorized };
}
