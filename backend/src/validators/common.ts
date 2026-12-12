import { z } from 'zod';

/** zod `error` option for a request body that is not a JSON object. */
export const bodyMustBeObject = { error: 'Request body must be a JSON object' };

/**
 * Builds a zod error-message function for a field's type check: "<label> is required" when
 * the field is absent, "<label> must be <expected>" when it has the wrong JSON type.
 *
 * @param label - Human-readable field name, e.g. `Ticket price`.
 * @param expected - The expected type with its article, e.g. `a number`.
 * @returns A function usable as a zod schema's `error` option.
 */
export function requiredOfType(label: string, expected: string) {
  return (issue: { input: unknown }): string =>
    issue.input === undefined ? `${label} is required` : `${label} must be ${expected}`;
}

/**
 * A required string field whose error says "required" when absent and "must be a string"
 * otherwise.
 *
 * @param label - Human-readable field name, e.g. `Email`.
 * @returns A zod string schema.
 */
export function requiredString(label: string): z.ZodString {
  return z.string({ error: requiredOfType(label, 'a string') });
}
