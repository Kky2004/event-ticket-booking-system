import { z } from 'zod';

/** bcrypt only uses the first 72 bytes of a password; longer ones would be silently truncated. */
const MAX_PASSWORD_BYTES = 72;
const MIN_PASSWORD_LENGTH = 8;
const MAX_NAME_LENGTH = 100;

const emailFormat = z.email();

/** A string field whose error says "required" when absent and "must be a string" otherwise. */
function requiredString(label: string) {
  return z.string({
    error: (issue) =>
      issue.input === undefined ? `${label} is required` : `${label} must be a string`,
  });
}

/**
 * Body of POST /api/auth/register. Only checks the email's format (ignoring surrounding
 * spaces); trimming and lowercasing happen in AuthService via normalizeEmail.
 */
export const registerSchema = z.object(
  {
    email: requiredString('Email').refine((value) => emailFormat.safeParse(value.trim()).success, {
      error: 'Email must be a valid email address',
    }),
    name: requiredString('Name')
      .trim()
      .min(1, { error: 'Name is required' })
      .max(MAX_NAME_LENGTH, {
        error: `Name must be at most ${String(MAX_NAME_LENGTH)} characters`,
      }),
    password: requiredString('Password')
      .min(MIN_PASSWORD_LENGTH, {
        error: `Password must be at least ${String(MIN_PASSWORD_LENGTH)} characters`,
      })
      .refine((value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES, {
        error: `Password must be at most ${String(MAX_PASSWORD_BYTES)} bytes`,
      }),
  },
  { error: 'Request body must be a JSON object' },
);
