import type { RequestHandler } from 'express';
import { unauthenticatedError } from '../errors/domainErrors';
import { InvalidTokenError } from '../services/security/tokenService';
import type { TokenService } from '../services/security/tokenService';

/** `Authorization: Bearer <token>`; the scheme is case-insensitive (RFC 7235). */
const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

/**
 * Creates middleware that requires a valid bearer access token. On success it sets
 * `req.user = { id, role }` from the verified claims (no database lookup) and calls next();
 * otherwise it forwards 401 UNAUTHORIZED. Unexpected token-service errors are passed on as-is.
 *
 * @param tokens - Verifies access tokens.
 * @returns An Express middleware.
 */
export function createAuthenticate(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const token = BEARER_PATTERN.exec(req.headers.authorization ?? '')?.[1];
    if (token === undefined) {
      next(unauthenticatedError());
      return;
    }
    try {
      const claims = tokens.verify(token);
      req.user = { id: claims.sub, role: claims.role };
    } catch (error) {
      next(error instanceof InvalidTokenError ? unauthenticatedError() : error);
      return;
    }
    next();
  };
}
