import type { ReactElement } from 'react';
import { Outlet } from 'react-router-dom';
import { NavBar } from './NavBar';

/**
 * The frame of every logged-in page: the NavBar on top and the page (Outlet) in <main>.
 *
 * @returns The layout.
 */
export function AppLayout(): ReactElement {
  return (
    <div className="min-h-svh">
      <NavBar />
      <main className="page py-8">
        <Outlet />
      </main>
    </div>
  );
}
