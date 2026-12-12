import type { AxiosAdapter } from 'axios';
import type { Api } from './api/api';
import type { TokenStorage } from './auth/tokenStorage';
import type { UnauthorizedSignal } from './auth/unauthorizedSignal';

/** The objects the app shares: the API, the session storage and the 401 signal. */
export interface AppServices {
  api: Api;
  storage: TokenStorage;
  unauthorized: UnauthorizedSignal;
}

/**
 * Builds the app's services and connects them: the HTTP client reads the token from the same
 * storage the AuthProvider uses, and a 401 notifies the signal the AuthProvider listens to.
 *
 * @param _options - An optional axios adapter (tests) and base URL.
 * @returns The services for ApiProvider and AuthProvider.
 */
export function createAppServices(
  _options: { adapter?: AxiosAdapter; baseURL?: string } = {},
): AppServices {
  throw new Error('Not implemented');
}
