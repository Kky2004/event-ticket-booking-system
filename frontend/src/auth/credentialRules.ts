/*
 * Client-side checks with the backend's rules and messages
 * (backend/src/validators/auth.schemas.ts), so most mistakes are shown before a request.
 */

/** The email format zod's z.email() accepts (the backend's check). */
const EMAIL_PATTERN =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

/** bcrypt only uses the first 72 bytes of a password. */
export const PASSWORD_MAX_BYTES = 72;

/** Shortest password accepted at registration, in characters. */
export const PASSWORD_MIN_LENGTH = 8;

/** Longest name, in characters after trimming. */
export const NAME_MAX_LENGTH = 100;

/** The login form's values. */
export interface LoginValues {
  email: string;
  password: string;
}

/** One message per invalid field. */
export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

/**
 * Checks the login form: a valid email (ignoring surrounding spaces) and a password of 1 to 72
 * bytes.
 *
 * @param values - The form's values.
 * @returns The error for each invalid field; empty when valid.
 */
export function validateLogin(values: LoginValues): FieldErrors<keyof LoginValues> {
  const errors: FieldErrors<keyof LoginValues> = {};
  const email = emailError(values.email);
  if (email !== undefined) {
    errors.email = email;
  }
  const password = passwordError(values.password, 1);
  if (password !== undefined) {
    errors.password = password;
  }
  return errors;
}

function emailError(raw: string): string | undefined {
  const email = raw.trim();
  if (email === '') {
    return 'Email is required';
  }
  return EMAIL_PATTERN.test(email) ? undefined : 'Email must be a valid email address';
}

/** Password checks; `minLength` is 1 at login and 8 at registration (in characters). */
function passwordError(password: string, minLength: number): string | undefined {
  if (password === '') {
    return 'Password is required';
  }
  if (password.length < minLength) {
    return `Password must be at least ${String(minLength)} characters`;
  }
  if (utf8Length(password) > PASSWORD_MAX_BYTES) {
    return `Password must be at most ${String(PASSWORD_MAX_BYTES)} bytes`;
  }
  return undefined;
}

function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** The register form's values. */
export interface RegisterValues {
  name: string;
  email: string;
  password: string;
}

/**
 * Checks the register form: name 1-100 characters after trimming, a valid email, password at
 * least 8 characters and at most 72 bytes.
 *
 * @param values - The form's values.
 * @returns The error for each invalid field; empty when valid.
 */
export function validateRegister(values: RegisterValues): FieldErrors<keyof RegisterValues> {
  const errors: FieldErrors<keyof RegisterValues> = {};
  const name = values.name.trim();
  if (name === '') {
    errors.name = 'Name is required';
  } else if (name.length > NAME_MAX_LENGTH) {
    errors.name = `Name must be at most ${String(NAME_MAX_LENGTH)} characters`;
  }
  const email = emailError(values.email);
  if (email !== undefined) {
    errors.email = email;
  }
  const password = passwordError(values.password, PASSWORD_MIN_LENGTH);
  if (password !== undefined) {
    errors.password = password;
  }
  return errors;
}
