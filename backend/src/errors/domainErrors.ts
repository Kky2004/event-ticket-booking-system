import { ConflictError } from './httpErrors';

/**
 * The error for registering an email that already has an account. Shared by the service
 * check and the repository's unique-constraint mapping so both respond identically.
 *
 * @returns A 409 ConflictError with code EMAIL_TAKEN.
 */
export function emailTakenError(): ConflictError {
  return new ConflictError('EMAIL_TAKEN', 'An account with this email already exists');
}
