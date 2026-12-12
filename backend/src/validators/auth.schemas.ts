import { z } from 'zod';

/** bcrypt only uses the first 72 bytes of a password; longer ones would be silently truncated. */
const MAX_PASSWORD_BYTES = 72;
const MIN_PASSWORD_LENGTH = 8;
const MAX_NAME_LENGTH = 100;

const emailFormat = z.email();
const bodyMustBeObject = { error: 'Request body must be a JSON object' };

/** A string field whose error says "required" when absent and "must be a string" otherwise. */
function requiredString(label: string) {
  return z.string({
    error: (issue) =>
      issue.input === undefined ? `${label} is required` : `${label} must be a string`,
  });
}

/** Email field: checks the format only (ignoring surrounding spaces); AuthService normalises it. */
const emailField = requiredString('Email').refine(
  (value) => emailFormat.safeParse(value.trim()).success,
  { error: 'Email must be a valid email address' },
);

/** Rejects passwords bcrypt would truncate. */
function withinBcryptLimit(value: string): boolean {
  return Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES;
}
const bcryptLimitError = { error: `Password must be at most ${String(MAX_PASSWORD_BYTES)} bytes` };

/** Body of POST /api/auth/register. */
export const registerSchema = z.object(
  {
    email: emailField,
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
      .refine(withinBcryptLimit, bcryptLimitError),
  },
  bodyMustBeObject,
);

/**
 * Body of POST /api/auth/login. No minimum password length: that rule belongs to
 * registration, and a too-short password simply fails to match (401).
 */
export const loginSchema = z.object(
  {
    email: emailField,
    password: requiredString('Password')
      .min(1, { error: 'Password is required' })
      .refine(withinBcryptLimit, bcryptLimitError),
  },
  bodyMustBeObject,
);
