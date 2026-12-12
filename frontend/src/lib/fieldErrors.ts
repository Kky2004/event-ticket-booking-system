import type { ApiError } from '../api/apiError';

/** An ApiError split into what belongs next to form fields and what goes in an alert. */
export interface SplitApiError<Field extends string> {
  /** One message per form field. */
  fieldErrors: Partial<Record<Field, string>>;
  /** The message for the alert, or null when everything was placed on a field. */
  formError: string | null;
}

/**
 * Places an ApiError on a form: each `details` entry whose path is one of the fields goes next
 * to that field, and so does an error whose code is mapped to a field (e.g. EMAIL_TAKEN ->
 * email). Everything else (unknown paths, other codes) goes to the alert.
 *
 * @param error - The failure.
 * @param fields - The form's field names.
 * @param codeFields - Error codes that belong to one field.
 * @returns Field errors and the alert message.
 */
export function splitApiError<Field extends string>(
  error: ApiError,
  fields: readonly Field[],
  codeFields: Partial<Record<string, Field>> = {},
): SplitApiError<Field> {
  const fieldErrors: Partial<Record<Field, string>> = {};
  const codeField = codeFields[error.code];
  if (codeField !== undefined) {
    fieldErrors[codeField] = error.message;
    return { fieldErrors, formError: null };
  }
  if (error.details.length === 0) {
    return { fieldErrors, formError: error.message };
  }
  const unplaced: string[] = [];
  for (const detail of error.details) {
    const field = fields.find((name) => name === detail.path);
    if (field === undefined) {
      unplaced.push(detail.message);
    } else {
      fieldErrors[field] ??= detail.message;
    }
  }
  return { fieldErrors, formError: unplaced.length > 0 ? unplaced.join(' ') : null };
}
