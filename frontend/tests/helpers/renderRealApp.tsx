import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../../src/App';
import { ApiProvider } from '../../src/api/ApiProvider';
import { createAppServices } from '../../src/appServices';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { SESSION_STORAGE_KEY } from '../../src/auth/tokenStorage';
import type { Session } from '../../src/auth/tokenStorage';
import { createFakeAdapter } from './fakeAdapter';
import type { FakeReply, RecordedRequest } from './fakeAdapter';
import { LocationDisplay } from './renderWithProviders';

/**
 * Answers one request of the fake backend (now, or later through a promise); `undefined` means
 * "not handled" (404).
 */
export type FakeRoute = (request: RecordedRequest) => FakeReply | Promise<FakeReply> | undefined;

/** What renderRealApp returns. */
export interface RealAppResult extends RenderResult {
  user: ReturnType<typeof userEvent.setup>;
  /** Every request the app sent, in order. */
  requests: RecordedRequest[];
  /** Replaces how the fake backend answers from now on. */
  setRoute: (route: FakeRoute) => void;
}

/**
 * Renders the whole app the way main.tsx wires it (createAppServices: the real HTTP client,
 * token storage and 401 signal, then ApiProvider and AuthProvider) on a fake network, inside a
 * MemoryRouter with a LocationDisplay.
 *
 * @param path - The starting URL.
 * @param route - How the fake backend answers.
 * @param session - A session saved before rendering, if any.
 * @returns The render result, a userEvent instance, the requests and a way to change answers.
 */
export function renderRealApp(
  path: string,
  route: FakeRoute,
  session: Session | null = null,
): RealAppResult {
  let current = route;
  const notFound: FakeReply = {
    status: 404,
    data: { error: { code: 'NOT_FOUND', message: 'Route not found' } },
  };
  const { adapter, requests } = createFakeAdapter((request) => current(request) ?? notFound);
  const services = createAppServices({ adapter, baseURL: '/api' });
  if (session !== null) {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }
  const user = userEvent.setup();
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <ApiProvider api={services.api}>
        <AuthProvider storage={services.storage} unauthorized={services.unauthorized}>
          <App />
          <LocationDisplay />
        </AuthProvider>
      </ApiProvider>
    </MemoryRouter>,
  );
  return {
    ...result,
    user,
    requests,
    setRoute: (next) => {
      current = next;
    },
  };
}

/**
 * Matches a request by method and URL (as passed to axios, without /api).
 *
 * @param request - The request.
 * @param method - e.g. 'GET'.
 * @param url - e.g. '/events/search'.
 * @returns Whether it matches.
 */
export function isRequest(request: RecordedRequest, method: string, url: string): boolean {
  return request.method === method && request.url === url;
}
