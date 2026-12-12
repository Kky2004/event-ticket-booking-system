import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';

/**
 * Shown for any URL the app does not know. Its link goes to /events, which sends a
 * logged-out visitor on to the login page.
 *
 * @returns The page.
 */
export function NotFoundPage(): ReactElement {
  return (
    <main className="page flex min-h-svh flex-col items-center justify-center py-20 text-center">
      <p className="font-display text-5xl font-bold text-brand-600">404</p>
      <h1 className="mt-4 text-2xl font-bold">Page not found</h1>
      <p className="mt-2 max-w-md text-ink-600">
        This page does not exist. Check the address, or go back to the events.
      </p>
      <Link
        to="/events"
        className="focus-ring mt-6 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
      >
        Go to events
      </Link>
    </main>
  );
}
