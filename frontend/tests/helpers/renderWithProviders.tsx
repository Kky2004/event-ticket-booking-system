import { render, screen } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ApiProvider } from '../../src/api/ApiProvider';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { SESSION_STORAGE_KEY, createTokenStorage } from '../../src/auth/tokenStorage';
import type { Session } from '../../src/auth/tokenStorage';
import { createUnauthorizedSignal } from '../../src/auth/unauthorizedSignal';
import type { UnauthorizedSignal } from '../../src/auth/unauthorizedSignal';
import { createFakeApi } from './fakeApi';
import type { FakeApi } from './fakeApi';

/** Options of renderWithProviders. */
export interface RenderOptions {
  /** The starting URL, or a URL with router state (e.g. `{ from, reason }`). */
  route?: string | { pathname: string; search?: string; state?: unknown };
  /** The fake Api; a fresh one by default. */
  api?: FakeApi;
  /** A session saved before rendering, so AuthProvider restores it. */
  session?: Session | null;
}

/** What renderWithProviders returns. */
export interface RenderWithProvidersResult extends RenderResult {
  user: ReturnType<typeof userEvent.setup>;
  api: FakeApi;
  unauthorized: UnauthorizedSignal;
}

/**
 * Renders UI the way the app does: MemoryRouter, ApiProvider with a fake Api, and AuthProvider
 * on real token storage (jsdom localStorage).
 *
 * @param ui - What to render, usually a <Routes> tree.
 * @param options - Start URL, fake Api and an optional saved session.
 * @returns The render result, a userEvent instance, the fake Api and the 401 signal.
 */
export function renderWithProviders(
  ui: ReactElement,
  options: RenderOptions = {},
): RenderWithProvidersResult {
  const api = options.api ?? createFakeApi();
  const unauthorized = createUnauthorizedSignal();
  if (options.session) {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(options.session));
  }
  const user = userEvent.setup();
  const result = render(
    <MemoryRouter initialEntries={[options.route ?? '/']}>
      <ApiProvider api={api}>
        <AuthProvider storage={createTokenStorage()} unauthorized={unauthorized}>
          {ui}
        </AuthProvider>
      </ApiProvider>
    </MemoryRouter>,
  );
  return { ...result, user, api, unauthorized };
}

/** Renders the current location (path + query) and its state, for asserting navigation. */
export function LocationDisplay(): ReactElement {
  const location = useLocation();
  return (
    // A plain div: <output> has the implicit role "status" and would clash with real alerts.
    <div data-testid="location" data-state={JSON.stringify(location.state ?? null)}>
      {location.pathname}
      {location.search}
    </div>
  );
}

/**
 * The path + query that LocationDisplay currently shows.
 *
 * @returns e.g. `/events?name=rock`.
 */
export function currentLocation(): string {
  return screen.getByTestId('location').textContent;
}

/**
 * The router state that LocationDisplay currently shows.
 *
 * @returns The parsed state, or null.
 */
export function currentLocationState(): unknown {
  return JSON.parse(screen.getByTestId('location').dataset.state ?? 'null');
}
