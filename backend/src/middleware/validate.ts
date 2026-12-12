import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import type { ErrorDetail } from '../errors/AppError';
import { ValidationError } from '../errors/httpErrors';

/**
 * Creates middleware that validates `req.body` against a zod schema. On success the
 * parsed (and possibly transformed) value replaces `req.body`; on failure it forwards a
 * 400 VALIDATION_ERROR listing each failing field path and message.
 *
 * @param schema - The zod schema the body must satisfy.
 * @returns An Express middleware.
 */
export function validate(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(new ValidationError(toErrorDetails(result.error)));
      return;
    }
    req.body = result.data;
    next();
  };
}

/**
 * Creates middleware that checks `req.params` against a zod schema, forwarding a 400
 * VALIDATION_ERROR (same details format as validate) when it does not match. The params are
 * left as they are; mount it before body validation so a bad id is reported first.
 *
 * @param schema - The zod schema the route params must satisfy.
 * @returns An Express middleware.
 */
export function validateParams(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(new ValidationError(toErrorDetails(result.error)));
      return;
    }
    next();
  };
}

/**
 * Creates middleware that parses `req.query` with a zod schema. On success the parsed (and
 * possibly transformed) value is stored in `res.locals.query`, since Express 5 does not allow
 * replacing `req.query`; on failure it forwards a 400 VALIDATION_ERROR (same details format
 * as validate).
 *
 * @param schema - The zod schema the query string must satisfy.
 * @returns An Express middleware.
 */
export function validateQuery(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(new ValidationError(toErrorDetails(result.error)));
      return;
    }
    res.locals.query = result.data;
    next();
  };
}

/** Keeps only path and message from each issue, so submitted values are never echoed. */
function toErrorDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join('.') : 'body',
    message: issue.message,
  }));
}
