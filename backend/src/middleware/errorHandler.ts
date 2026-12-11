import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/AppError';

/** Dependencies of the error handler. */
export interface ErrorHandlerDeps {
  /** Called with every unexpected (non-AppError) error. */
  logError: (error: unknown) => void;
}

/**
 * Creates the final Express error handler, which sends every error in the standard
 * `{ "error": { "code", "message" } }` format. Unexpected errors are logged and
 * reported as a generic 500 so internal details never reach the client.
 *
 * @param deps - Logger for unexpected errors.
 * @returns An Express error-handling middleware.
 */
export function createErrorHandler({ logError }: ErrorHandlerDeps): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
      return;
    }
    logError(error);
    res
      .status(500)
      .json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
  };
}
