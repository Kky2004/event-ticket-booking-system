import type { RequestHandler } from 'express';
import { adminRequiredError, unauthenticatedError } from '../errors/domainErrors';
import { Role } from '../generated/prisma/enums';

/**
 * Allows only admins through. Mount it after authenticate: an authenticated non-admin gets
 * 403 FORBIDDEN, and a request with no authenticated user (authenticate missing from the
 * chain) gets 401 UNAUTHORIZED rather than being let through.
 */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.user === undefined) {
    next(unauthenticatedError());
    return;
  }
  if (req.user.role !== Role.ADMIN) {
    next(adminRequiredError());
    return;
  }
  next();
};
