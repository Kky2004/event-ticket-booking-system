/**
 * Whether a value is a plain JSON-like object (not null, not an array), so its properties can
 * be read safely as unknown.
 *
 * @param value - Any value.
 * @returns True for objects such as `{ a: 1 }`.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
