/**
 * Canonical form of an email address for storage and lookup, so the same mailbox
 * cannot be registered twice with different casing or surrounding spaces.
 *
 * @param email - Email as entered by the user.
 * @returns The email trimmed and lowercased.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
