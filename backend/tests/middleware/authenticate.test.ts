import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../../src/errors/httpErrors';
import { createAuthenticate } from '../../src/middleware/authenticate';
import { InvalidTokenError } from '../../src/services/security/tokenService';
import type { TokenClaims } from '../../src/services/security/tokenService';
import { FakeTokenService } from '../helpers/fakes/fakeTokenService';

describe('authenticate middleware', () => {
  function run(authorization: string | undefined, tokens = new FakeTokenService()) {
    const headers = authorization === undefined ? {} : { authorization };
    const req = { headers } as unknown as Request;
    const res = {} as unknown as Response;
    const next = jest.fn() as jest.MockedFunction<NextFunction>;

    createAuthenticate(tokens)(req, res, next);

    return { req, next };
  }

  /** The single argument next() was called with. */
  function forwardedError(next: jest.MockedFunction<NextFunction>): unknown {
    expect(next).toHaveBeenCalledTimes(1);
    return next.mock.calls[0]?.[0];
  }

  it('sets req.user from a valid bearer token and calls next() with no error', () => {
    const { req, next } = run('Bearer token-for:user-1:ADMIN');

    expect(req.user).toEqual({ id: 'user-1', role: 'ADMIN' });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  /** A token service that reports every token as expired, as the real one does after exp. */
  class ExpiredTokenService extends FakeTokenService {
    override verify(): TokenClaims {
      throw new InvalidTokenError('jwt expired');
    }
  }
  const expiredTokens = new ExpiredTokenService();

  it.each([
    ['no Authorization header', undefined, undefined],
    ['a non-Bearer scheme', 'Basic dXNlcjpwYXNz', undefined],
    ['an empty token after Bearer', 'Bearer ', undefined],
    ['"Bearer" with no token at all', 'Bearer', undefined],
    ['a malformed token', 'Bearer not-a-real-token', undefined],
    ['an expired token', 'Bearer token-for:user-1:USER', expiredTokens],
  ])('rejects %s with 401 UNAUTHORIZED and leaves req.user unset', (_case, header, tokens) => {
    const { req, next } = run(header, tokens);

    const error = forwardedError(next);
    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error).toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Missing or invalid access token',
    });
    expect(req.user).toBeUndefined();
  });

  it('passes unexpected errors from the token service on unchanged (not as 401)', () => {
    const tokens = new FakeTokenService();
    const failure = new Error('crypto backend unavailable');
    jest.spyOn(tokens, 'verify').mockImplementation(() => {
      throw failure;
    });

    const { next } = run('Bearer token-for:user-1:USER', tokens);

    expect(forwardedError(next)).toBe(failure);
  });
});
