import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from './httpErrors';

/**
 * The error for an event whose date and time is not after the current time.
 *
 * @returns A 400 ValidationError with a detail on `dateTime`.
 */
export function eventDateNotInFutureError(): ValidationError {
  return new ValidationError([
    { path: 'dateTime', message: 'Event date and time must be in the future' },
  ]);
}

/**
 * The error for registering an email that already has an account. Shared by the service
 * check and the repository's unique-constraint mapping so both respond identically.
 *
 * @returns A 409 ConflictError with code EMAIL_TAKEN.
 */
export function emailTakenError(): ConflictError {
  return new ConflictError('EMAIL_TAKEN', 'An account with this email already exists');
}

/**
 * The error for a failed login. Deliberately identical for an unknown email and a wrong
 * password, so responses do not reveal which accounts exist.
 *
 * @returns A 401 UnauthorizedError with code INVALID_CREDENTIALS.
 */
export function invalidCredentialsError(): UnauthorizedError {
  return new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password');
}

/**
 * The error for a request without a usable access token. Deliberately identical for a
 * missing header, a wrong scheme and a malformed, forged or expired token.
 *
 * @returns A 401 UnauthorizedError with code UNAUTHORIZED.
 */
export function unauthenticatedError(): UnauthorizedError {
  return new UnauthorizedError('UNAUTHORIZED', 'Missing or invalid access token');
}

/**
 * The error for an authenticated caller who is not an admin.
 *
 * @returns A 403 ForbiddenError with code FORBIDDEN.
 */
export function adminRequiredError(): ForbiddenError {
  return new ForbiddenError('FORBIDDEN', 'Admin access required');
}
