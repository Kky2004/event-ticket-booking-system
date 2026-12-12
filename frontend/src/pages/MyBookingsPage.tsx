import type { ReactElement } from 'react';

/**
 * The signed-in user's bookings. A placeholder heading until group F6.
 *
 * @returns The page.
 */
export function MyBookingsPage(): ReactElement {
  return (
    <section>
      <h1 className="text-3xl font-bold">My bookings</h1>
      <p className="mt-2 text-ink-600">Your bookings will be listed here soon.</p>
    </section>
  );
}
