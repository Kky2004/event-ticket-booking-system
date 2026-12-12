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
export function createAuthApi(http: AxiosInstance): AuthApi {
  return {
    async register(input) {
      const response = await http.post<{ user: User }>('/auth/register', input);
      return response.data.user;
    },
    async login(input) {
      const response = await http.post<LoginResult>('/auth/login', input);
      return { token: response.data.token, user: response.data.user };
    },
  };
}
