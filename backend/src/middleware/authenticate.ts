import type { RequestHandler } from 'express';
import type { TokenService } from '../services/security/tokenService';

/**
 * Not implemented yet (RED stub).
 *
 * @param _tokens - Verifies access tokens.
 * @returns A middleware that currently lets every request through.
 */
export function createAuthenticate(_tokens: TokenService): RequestHandler {
  return (_req, _res, next) => {
    next();
  };
}
