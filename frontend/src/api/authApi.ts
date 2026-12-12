import type { AxiosInstance } from 'axios';
import type { LoginInput, LoginResult, RegisterInput, User } from './types';

/** The auth endpoints. */
export interface AuthApi {
  /**
   * POST /auth/register.
   *
   * @returns The new user (no token: log in next).
   * @throws {ApiError} VALIDATION_ERROR, EMAIL_TAKEN, network errors.
   */
  register(input: RegisterInput): Promise<User>;
  /**
   * POST /auth/login.
   *
   * @returns The access token and the user.
   * @throws {ApiError} VALIDATION_ERROR, INVALID_CREDENTIALS, network errors.
   */
  login(input: LoginInput): Promise<LoginResult>;
}

/**
 * Creates the auth API on top of the app's HTTP client.
 *
 * @param http - The client from createHttpClient.
 * @returns The auth API.
 */
export function createAuthApi(_http: AxiosInstance): AuthApi {
  throw new Error('Not implemented');
}
