/**
 * Canonical form of an event code for storage and lookup, so the same code cannot be
 * used twice with different casing or surrounding spaces.
 *
 * @param eventCode - Event code as entered.
 * @returns The code trimmed and uppercased; empty if it was only whitespace.
 */
export function normalizeEventCode(eventCode: string): string {
  return eventCode.trim().toUpperCase();
}
