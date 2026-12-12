import type { ReactElement } from 'react';

/**
 * Root component. For now a placeholder shell; the route table replaces it in later cycles.
 *
 * @returns The application UI.
 */
export function App(): ReactElement {
  return (
    <main className="page py-16">
      <h1 className="text-3xl font-bold">Event Tickets</h1>
      <p className="mt-2 text-ink-600">Find upcoming events and book your seats.</p>
    </main>
  );
}
