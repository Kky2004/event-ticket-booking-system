import { AppError } from './AppError';
import type { ErrorDetail } from './AppError';

/** 409 Conflict: the request clashes with existing data, e.g. a duplicate unique field. */
export class ConflictError extends AppError {
  /**
   * @param code - Stable error code, e.g. `EMAIL_TAKEN`.
   * @param message - Human-readable explanation for the client.
   */
  constructor(code: string, message: string) {
    super(409, code, message);
    this.name = 'ConflictError';
  }
}

/** 400 Bad Request: the request body, route params or query string failed validation. */
export class ValidationError extends AppError {
  /**
   * @param details - Which fields failed and why (without the submitted values).
   */
  constructor(details: readonly ErrorDetail[]) {
    super(400, 'VALIDATION_ERROR', 'Invalid request', details);
    this.name = 'ValidationError';
  }
}

/** 400 Bad Request with a specific code, for a broken business rule on the input. */
export class BadRequestError extends AppError {
  /**
   * @param code - Stable error code, e.g. `INVALID_TICKETS`.
   * @param message - Human-readable explanation for the client.
   * @param details - Optional per-field problems (without the submitted values).
   */
  constructor(code: string, message: string, details?: readonly ErrorDetail[]) {
    super(400, code, message, details);
    this.name = 'BadRequestError';
  }
}

/** 401 Unauthorized: missing or invalid credentials. */
export class UnauthorizedError extends AppError {
  /**
   * @param code - Stable error code, e.g. `INVALID_CREDENTIALS`.
   * @param message - Human-readable explanation for the client.
   */
  constructor(code: string, message: string) {
    super(401, code, message);
    this.name = 'UnauthorizedError';
  }
}

/** 403 Forbidden: the caller is authenticated but not allowed to do this. */
export class ForbiddenError extends AppError {
  /**
   * @param code - Stable error code, e.g. `FORBIDDEN`.
   * @param message - Human-readable explanation for the client.
   */
  constructor(code: string, message: string) {
    super(403, code, message);
    this.name = 'ForbiddenError';
  }
}

/** 404 Not Found: the requested resource does not exist. */
export class NotFoundError extends AppError {
  /**
   * @param code - Stable error code, e.g. `NOT_FOUND`.
   * @param message - Human-readable explanation for the client.
   */
  constructor(code: string, message: string) {
    super(404, code, message);
    this.name = 'NotFoundError';
  }
}
