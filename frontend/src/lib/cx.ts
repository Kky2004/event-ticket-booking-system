/**
 * Joins class names, skipping empty and falsy entries.
 *
 * @param classes - Class names, or false/null/undefined for "none".
 * @returns The class attribute value.
 */
export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
