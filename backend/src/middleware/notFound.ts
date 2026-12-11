import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';

/**
 * Catch-all for requests that matched no route: forwards a 404 `NOT_FOUND` AppError.
 */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
};
