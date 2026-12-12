import { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import {
  ApiError,
  NETWORK_ERROR,
  NETWORK_ERROR_MESSAGE,
  UNKNOWN_ERROR,
  UNKNOWN_ERROR_MESSAGE,
  toApiError,
} from '../../src/api/apiError';

const config: InternalAxiosRequestConfig = { headers: new AxiosHeaders(), url: '/events' };

/** An axios error for a request that got this response. */
function responseError(status: number, data: unknown): AxiosError {
  const response: AxiosResponse = {
    data,
    status,
    statusText: '',
    headers: {},
    config,
  };
  return new AxiosError(
    `Request failed with status code ${String(status)}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    response,
  );
}

describe('toApiError', () => {
  describe('backend error bodies', () => {
    it('keeps status, code and message', () => {
      const error = toApiError(
        responseError(409, {
          error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' },
        }),
      );

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toBeInstanceOf(Error);
      expect(error.status).toBe(409);
      expect(error.code).toBe('EMAIL_TAKEN');
      expect(error.message).toBe('An account with this email already exists');
      expect(error.details).toEqual([]);
    });

    it('keeps the field details', () => {
      const error = toApiError(
        responseError(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: [
              { path: 'email', message: 'Email must be a valid email address' },
              { path: 'password', message: 'Password must be at least 8 characters' },
            ],
          },
        }),
      );

      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.details).toEqual([
        { path: 'email', message: 'Email must be a valid email address' },
        { path: 'password', message: 'Password must be at least 8 characters' },
      ]);
    });

    it('drops malformed detail entries and ignores details that are not a list', () => {
      const mixed = toApiError(
        responseError(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: [{ path: 'name', message: 'Name is required' }, { path: 1 }, 'oops', null],
          },
        }),
      );
      const notAList = toApiError(
        responseError(400, { error: { code: 'X', message: 'Y', details: 'nope' } }),
      );

      expect(mixed.details).toEqual([{ path: 'name', message: 'Name is required' }]);
      expect(notAList.details).toEqual([]);
    });

    it('handles 401 and 500 bodies the same way', () => {
      const unauthorized = toApiError(
        responseError(401, { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
      );
      const internal = toApiError(
        responseError(500, {
          error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
        }),
      );

      expect([unauthorized.status, unauthorized.code]).toEqual([401, 'UNAUTHORIZED']);
      expect([internal.status, internal.code]).toEqual([500, 'INTERNAL_ERROR']);
    });
  });

  describe('no response', () => {
    it('is NETWORK_ERROR with no status', () => {
      const error = toApiError(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {}));

      expect(error.status).toBeNull();
      expect(error.code).toBe(NETWORK_ERROR);
      expect(error.message).toBe(NETWORK_ERROR_MESSAGE);
    });

    it('treats a timeout as NETWORK_ERROR', () => {
      const error = toApiError(
        new AxiosError('timeout of 10000ms exceeded', AxiosError.ECONNABORTED, config, {}),
      );

      expect(error.code).toBe(NETWORK_ERROR);
    });
  });

  describe('responses without the backend error format', () => {
    it.each([
      [
        'an HTML page',
        '<!DOCTYPE html><html><body><pre>Error: proxy failed at x.js:1</pre></body></html>',
      ],
      ['plain text', 'Bad Gateway'],
      ['an empty body', ''],
      ['JSON without error', { message: 'nope' }],
      ['an error without a code', { error: { message: 'Hi' } }],
      ['an empty code and message', { error: { code: '', message: '' } }],
      ['a non-string message', { error: { code: 'X', message: 42 } }],
      ['null', null],
    ])('is UNKNOWN_ERROR with a generic message for %s, keeping the status', (_label, data) => {
      const error = toApiError(responseError(502, data));

      expect(error.status).toBe(502);
      expect(error.code).toBe(UNKNOWN_ERROR);
      expect(error.message).toBe(UNKNOWN_ERROR_MESSAGE);
      expect(error.details).toEqual([]);
    });
  });

  describe('other failures', () => {
    it('never shows the message or stack of a plain Error', () => {
      const bug = new TypeError("Cannot read properties of undefined (reading 'x')");

      const error = toApiError(bug);

      expect(error.status).toBeNull();
      expect(error.code).toBe(UNKNOWN_ERROR);
      expect(error.message).toBe(UNKNOWN_ERROR_MESSAGE);
    });

    it.each([
      ['a string', 'boom'],
      ['undefined', undefined],
      ['an object', { code: 'X' }],
    ])('is UNKNOWN_ERROR for %s', (_label, thrown) => {
      expect(toApiError(thrown).code).toBe(UNKNOWN_ERROR);
    });

    it('returns an ApiError unchanged', () => {
      const original = new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Admins only' });

      expect(toApiError(original)).toBe(original);
    });
  });
});

describe('ApiError', () => {
  it('defaults details to an empty list and is named ApiError', () => {
    const error = new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Event not found' });

    expect(error.name).toBe('ApiError');
    expect(error.details).toEqual([]);
  });
});
