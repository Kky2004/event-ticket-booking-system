import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/apiError';
import { createAuthApi } from '../../src/api/authApi';
import type { User } from '../../src/api/types';
import { httpWith } from '../helpers/apiHarness';

const user: User = {
  id: 'a5ff04a4-2d19-4aa2-abf5-2d6c76c269a0',
  email: 'asha@example.com',
  name: 'Asha',
  role: 'USER',
  createdAt: '2026-12-12T13:51:14.868Z',
};

describe('authApi', () => {
  describe('register', () => {
    it('POSTs email, name and password to /api/auth/register and returns the user', async () => {
      const { http, requests } = httpWith({ status: 201, data: { user } });

      const created = await createAuthApi(http).register({
        email: 'Asha@Example.com',
        name: 'Asha',
        password: 'S3cure!pass',
      });

      expect(requests).toHaveLength(1);
      expect(requests[0]).toMatchObject({
        method: 'POST',
        fullUrl: '/api/auth/register',
        body: { email: 'Asha@Example.com', name: 'Asha', password: 'S3cure!pass' },
      });
      expect(created).toEqual(user);
    });

    it('rejects with EMAIL_TAKEN as an ApiError', async () => {
      const { http } = httpWith({
        status: 409,
        data: {
          error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' },
        },
      });

      const failure: unknown = await createAuthApi(http)
        .register({ email: 'asha@example.com', name: 'Asha', password: 'S3cure!pass' })
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(ApiError);
      expect(failure).toMatchObject({ status: 409, code: 'EMAIL_TAKEN' });
    });
  });

  describe('login', () => {
    it('POSTs email and password to /api/auth/login and returns token and user', async () => {
      const { http, requests } = httpWith({ status: 200, data: { token: 'jwt-token', user } });

      const result = await createAuthApi(http).login({
        email: 'asha@example.com',
        password: 'S3cure!pass',
      });

      expect(requests[0]).toMatchObject({
        method: 'POST',
        fullUrl: '/api/auth/login',
        body: { email: 'asha@example.com', password: 'S3cure!pass' },
      });
      expect(result).toEqual({ token: 'jwt-token', user });
    });

    it('rejects with INVALID_CREDENTIALS as an ApiError', async () => {
      const { http } = httpWith({
        status: 401,
        data: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
      });

      const failure: unknown = await createAuthApi(http)
        .login({ email: 'asha@example.com', password: 'wrong-password' })
        .catch((error: unknown) => error);

      expect(failure).toMatchObject({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    });
  });
});
