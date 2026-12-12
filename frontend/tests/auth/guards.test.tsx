import { act, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PublicOnly } from '../../src/auth/PublicOnly';
import { RedirectAdmins } from '../../src/auth/RedirectAdmins';
import { RequireAdmin } from '../../src/auth/RequireAdmin';
import { RequireAuth } from '../../src/auth/RequireAuth';
import { makeSession, makeUser } from '../helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  currentLocationState,
  renderWithProviders,
} from '../helpers/renderWithProviders';
import type { RenderOptions } from '../helpers/renderWithProviders';

function renderApp(route: RenderOptions['route'], options: Omit<RenderOptions, 'route'> = {}) {
  return renderWithProviders(
    <>
      <Routes>
        <Route element={<PublicOnly />}>
          <Route path="/login" element={<h1>Login page</h1>} />
          <Route path="/register" element={<h1>Register page</h1>} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<RedirectAdmins />}>
            <Route path="/events" element={<h1>Events page</h1>} />
            <Route path="/bookings" element={<h1>Bookings page</h1>} />
          </Route>
          <Route element={<RequireAdmin />}>
            <Route path="/admin/events" element={<h1>Admin page</h1>} />
          </Route>
        </Route>
      </Routes>
      <LocationDisplay />
    </>,
    { route, ...options },
  );
}

const userSession = () => makeSession(makeUser({ role: 'USER' }));
const adminSession = () => makeSession(makeUser({ role: 'ADMIN', name: 'Admin' }));

describe('RequireAuth', () => {
  it('shows the page to a logged-in user', () => {
    renderApp('/bookings', { session: userSession() });

    expect(screen.getByRole('heading', { name: 'Bookings page' })).toBeInTheDocument();
  });

  it('sends a logged-out visitor to /login with the page they wanted (path and query)', () => {
    renderApp('/bookings?tab=past');

    expect(screen.getByRole('heading', { name: 'Login page' })).toBeInTheDocument();
    expect(currentLocation()).toBe('/login');
    expect(currentLocationState()).toMatchObject({
      from: { pathname: '/bookings', search: '?tab=past' },
    });
    expect(currentLocationState()).not.toHaveProperty('reason');
  });

  it('sends the user to /login with reason expired after a 401', () => {
    const { unauthorized } = renderApp('/bookings', { session: userSession() });

    act(() => {
      unauthorized.notify();
    });

    expect(screen.getByRole('heading', { name: 'Login page' })).toBeInTheDocument();
    expect(currentLocationState()).toMatchObject({
      from: { pathname: '/bookings' },
      reason: 'expired',
    });
  });

  it('treats an expired saved session as logged out', () => {
    renderApp('/events', {
      session: makeSession(makeUser(), new Date(Date.now() - 1000)),
    });

    expect(currentLocation()).toBe('/login');
  });
});

describe('PublicOnly', () => {
  it.each(['/login', '/register'])('shows %s to a logged-out visitor', (route) => {
    renderApp(route);

    expect(currentLocation()).toBe(route);
  });

  it.each(['/login', '/register'])('sends a logged-in user from %s to /events', (route) => {
    renderApp(route, { session: userSession() });

    expect(screen.getByRole('heading', { name: 'Events page' })).toBeInTheDocument();
    expect(currentLocation()).toBe('/events');
  });

  it('sends a logged-in user to state.from when there is one', () => {
    renderApp(
      { pathname: '/login', state: { from: { pathname: '/bookings', search: '' } } },
      { session: userSession() },
    );

    expect(currentLocation()).toBe('/bookings');
  });
});

describe('PublicOnly for an ADMIN', () => {
  it.each(['/login', '/register'])('sends a logged-in ADMIN from %s to /admin/events', (route) => {
    renderApp(route, { session: adminSession() });

    expect(screen.getByRole('heading', { name: 'Admin page' })).toBeInTheDocument();
    expect(currentLocation()).toBe('/admin/events');
  });

  it.each(['/events', '/bookings'])('ignores state.from %s for an ADMIN', (pathname) => {
    renderApp(
      { pathname: '/login', state: { from: { pathname, search: '?x=1' } } },
      { session: adminSession() },
    );

    expect(currentLocation()).toBe('/admin/events');
  });
});

describe('RedirectAdmins', () => {
  it.each(['/events', '/bookings', '/events?name=rock'])(
    'sends an ADMIN from %s to /admin/events',
    (route) => {
      renderApp(route, { session: adminSession() });

      expect(screen.getByRole('heading', { name: 'Admin page' })).toBeInTheDocument();
      expect(currentLocation()).toBe('/admin/events');
    },
  );

  it.each([
    ['/events', 'Events page'],
    ['/bookings', 'Bookings page'],
  ])('shows %s to a USER', (route, heading) => {
    renderApp(route, { session: userSession() });

    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(currentLocation()).toBe(route);
  });

  it('sends a logged-out visitor to /login first', () => {
    renderApp('/events');

    expect(currentLocation()).toBe('/login');
  });
});

describe('RequireAdmin', () => {
  it('shows admin pages to an ADMIN', () => {
    renderApp('/admin/events', { session: adminSession() });

    expect(screen.getByRole('heading', { name: 'Admin page' })).toBeInTheDocument();
  });

  it('shows a USER the Forbidden page at the same URL, without redirecting', () => {
    renderApp('/admin/events', { session: userSession() });

    expect(screen.getByRole('heading', { level: 1, name: 'Admins only' })).toBeInTheDocument();
    expect(screen.getByText(/you need an admin account to see this page/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin page' })).not.toBeInTheDocument();
    expect(currentLocation()).toBe('/admin/events');
  });

  it('offers a way back to the events from the Forbidden page', async () => {
    const { user } = renderApp('/admin/events', { session: userSession() });

    await user.click(screen.getByRole('link', { name: 'Back to events' }));

    expect(screen.getByRole('heading', { name: 'Events page' })).toBeInTheDocument();
  });

  it('sends a logged-out visitor to /login first, remembering the admin page', () => {
    renderApp('/admin/events');

    expect(currentLocation()).toBe('/login');
    expect(currentLocationState()).toMatchObject({ from: { pathname: '/admin/events' } });
  });
});
