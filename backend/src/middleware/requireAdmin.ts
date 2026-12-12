import type { RequestHandler } from 'express';

/** Not implemented yet (RED stub): lets every request through. */
export const requireAdmin: RequestHandler = (_req, _res, next) => {
  next();
};
