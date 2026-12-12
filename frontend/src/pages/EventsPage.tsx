import type { ReactElement } from 'react';

/**
 * The upcoming events dashboard. A placeholder heading until group F4.
 *
 * @returns The page.
 */
export function EventsPage(): ReactElement {
  return (
    <section>
      <h1 className="text-3xl font-bold">Upcoming events</h1>
      <p className="mt-2 text-ink-600">Search and book events here soon.</p>
    </section>
  );
}
