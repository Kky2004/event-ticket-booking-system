const eventDateFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/**
 * Formats an event's start for display in the user's local time zone,
 * e.g. "Sun, 20 Dec, 2026, 7:30 pm".
 *
 * @param isoDateTime - The start as ISO 8601, as the API sends it.
 * @returns The formatted local date and time.
 */
export function formatEventDate(isoDateTime: string): string {
  return eventDateFormat.format(new Date(isoDateTime));
}
