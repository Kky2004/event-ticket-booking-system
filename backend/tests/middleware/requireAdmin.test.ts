import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../src/errors/httpErrors';
import { Role } from '../../src/generated/prisma/enums';
import { requireAdmin } from '../../src/middleware/requireAdmin';
import type { AuthenticatedUser } from '../../src/types/express';

describe('requireAdmin middleware', () => {
  function run(user: AuthenticatedUser | undefined) {
    const req = (user === undefined ? {} : { user }) as unknown as Request;
    const res = {} as unknown as Response;
    const next = jest.fn() as jest.MockedFunction<NextFunction>;

    requireAdmin(req, res, next);

    return next;
  }

  it('lets an ADMIN through: next() with no error', () => {
    const next = run({ id: 'admin-1', role: Role.ADMIN });

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('forwards 403 FORBIDDEN for a USER and never calls next() without an error', () => {
    const next = run({ id: 'user-1', role: Role.USER });

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0]?.[0];
    expect(error).toBeInstanceOf(ForbiddenError);
    expect(error).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('forwards 401 UNAUTHORIZED when no user was authenticated, and never lets the request through', () => {
    const next = run(undefined);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0]?.[0];
    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
  });
});
