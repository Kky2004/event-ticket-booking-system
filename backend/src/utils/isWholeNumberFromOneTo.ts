/**
 * Run-time check for a count that may come from untyped JSON (tickets to book, seats to add).
 *
 * @param value - The value to check.
 * @param max - Largest accepted count (inclusive).
 * @returns True when `value` is a number that is a whole number from 1 to `max`; false for
 *   NaN, Infinity, fractions, non-numbers, null and undefined.
 */
export function isWholeNumberFromOneTo(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;
}
