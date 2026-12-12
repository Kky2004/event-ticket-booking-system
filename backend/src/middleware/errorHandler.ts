import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/AppError';

/** Dependencies of the error handler. */
export interface ErrorHandlerDeps {
  /** Called with every unexpected (non-AppError) error. */
  logError: (error: unknown) => void;
}

/**
 * Creates the final Express error handler, which sends every error in the standard
 * `{ "error": { "code", "message", "details"? } }` format. Malformed JSON bodies become
 * 400 INVALID_JSON. Unexpected errors are logged and reported as a generic 500 so
 * internal details never reach the client.
 *
 * @param deps - Logger for unexpected errors.
 * @returns An Express error-handling middleware.
 */
export function createErrorHandler({ logError }: ErrorHandlerDeps): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    if (error instanceof AppError) {
      const { code, message, details } = error;
      res
        .status(error.statusCode)
        .json({ error: details ? { code, message, details } : { code, message } });
      return;
    }
    if (isJsonParseError(error)) {
      res
        .status(400)
        .json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
      return;
    }
    logError(error);
    res
      .status(500)
      .json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
  };
}

/** express.json() reports unparseable bodies as errors with `type: 'entity.parse.failed'`. */
function isJsonParseError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  );
}
