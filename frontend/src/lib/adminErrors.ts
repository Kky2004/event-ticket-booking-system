import type { ApiError } from '../api/apiError';
import { splitApiError } from './fieldErrors';
import type { SplitApiError } from './fieldErrors';

/**
 * Shown when the API answers 403 to an admin action. The UI only hides admin controls; the
 * backend checks the role, so this happens if the role changed after login. It does not log
 * the user out.
 */
export const ADMIN_ONLY_MESSAGE = 'You need an admin account to do this.';

/** Shown when the event acted on no longer exists (404); the list is reloaded meanwhile. */
export const EVENT_MISSING_MESSAGE = 'This event no longer exists. The list has been refreshed.';

/**
 * Places an error from an admin action on a form, like splitApiError, but a 403 always becomes
 * {@link ADMIN_ONLY_MESSAGE} in the alert.
 *
 * @param error - The failure.
 * @param fields - The form's field names.
 * @param codeFields - Error codes that belong to one field.
 * @returns Field errors and the alert message.
 */
export function splitAdminError<Field extends string>(
  error: ApiError,
  fields: readonly Field[],
  codeFields: Partial<Record<string, Field>> = {},
): SplitApiError<Field> {
  if (error.status === 403) {
    return { fieldErrors: {}, formError: ADMIN_ONLY_MESSAGE };
  }
  return splitApiError(error, fields, codeFields);
}
