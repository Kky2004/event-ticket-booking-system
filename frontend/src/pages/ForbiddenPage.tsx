import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';

/**
 * Shown at an admin-only URL to a logged-in user without the ADMIN role.
 *
 * @returns The page.
 */
export function ForbiddenPage(): ReactElement {
  return (
    <section className="page flex flex-col items-center py-20 text-center">
      <p className="font-display text-5xl font-bold text-brand-600">403</p>
      <h1 className="mt-4 text-2xl font-bold">Admins only</h1>
      <p className="mt-2 max-w-md text-ink-600">
        You need an admin account to see this page. If you think you should have access, ask an
        administrator.
      </p>
      <Link
        to="/events"
        className="focus-ring mt-6 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
      >
        Back to events
      </Link>
    </section>
  );
}
