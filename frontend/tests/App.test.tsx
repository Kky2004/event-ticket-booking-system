import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { makeSession, makeUser } from './helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  renderWithProviders,
} from './helpers/renderWithProviders';
import type { RenderOptions } from './helpers/renderWithProviders';

function renderApp(route: string, options: Omit<RenderOptions, 'route'> = {}) {
  return renderWithProviders(
    <>
      <App />
      <LocationDisplay />
    </>,
    { route, ...options },
  );
}

const asUser = () => makeSession(makeUser({ role: 'USER', name: 'Asha' }));
const asAdmin = () => makeSession(makeUser({ role: 'ADMIN', name: 'Riya Admin' }));
const pageHeading = (name: string) => screen.getByRole('heading', { level: 1, name });

describe('App routes', () => {
  describe('/', () => {
    it('goes to /login when logged out', () => {
      renderApp('/');

      expect(pageHeading('Log in')).toBeInTheDocument();
      expect(currentLocation()).toBe('/login');
    });

    it('goes to /events when logged in', () => {
      renderApp('/', { session: asUser() });

      expect(pageHeading('Upcoming events')).toBeInTheDocument();
      expect(currentLocation()).toBe('/events');
    });

    it('goes to /admin/events for an ADMIN', () => {
      renderApp('/', { session: asAdmin() });

      expect(pageHeading('Manage events')).toBeInTheDocument();
      expect(currentLocation()).toBe('/admin/events');
    });
  });

  describe('public pages', () => {
    it.each([
      ['/login', 'Log in'],
      ['/register', 'Create an account'],
    ])('shows %s when logged out', (route, heading) => {
      renderApp(route);

      expect(pageHeading(heading)).toBeInTheDocument();
    });

    it.each(['/login', '/register'])('sends a logged-in user from %s to /events', (route) => {
      renderApp(route, { session: asUser() });

      expect(pageHeading('Upcoming events')).toBeInTheDocument();
      expect(currentLocation()).toBe('/events');
    });

    it.each(['/login', '/register'])(
      'sends a logged-in ADMIN from %s to /admin/events',
      (route) => {
        renderApp(route, { session: asAdmin() });

        expect(pageHeading('Manage events')).toBeInTheDocument();
        expect(currentLocation()).toBe('/admin/events');
      },
    );
  });

  describe('pages behind login', () => {
    it.each([
      ['/events', 'Upcoming events'],
      ['/bookings', 'My bookings'],
    ])('shows %s inside the app layout', (route, heading) => {
      renderApp(route, { session: asUser() });

      expect(
        within(screen.getByRole('main')).getByRole('heading', { level: 1, name: heading }),
      ).toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    });

    it.each(['/events', '/bookings', '/admin/events'])(
      'sends a logged-out visitor from %s to /login',
      (route) => {
        renderApp(route);

        expect(pageHeading('Log in')).toBeInTheDocument();
        expect(currentLocation()).toBe('/login');
      },
    );

    it('returns to the wanted page after logging in', async () => {
      const { user, api } = renderApp('/bookings');
      api.auth.login.mockResolvedValue(asUser());

      await user.type(screen.getByLabelText('Email'), 'asha@example.com');
      await user.type(screen.getByLabelText('Password'), 'S3cure!pass');
      await user.click(screen.getByRole('button', { name: /log in/i }));

      expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
      expect(currentLocation()).toBe('/bookings');
    });

    it.each(['/events', '/bookings'])(
      'sends an ADMIN from %s to /admin/events, inside the app layout',
      (route) => {
        renderApp(route, { session: asAdmin() });

        expect(
          within(screen.getByRole('main')).getByRole('heading', {
            level: 1,
            name: 'Manage events',
          }),
        ).toBeInTheDocument();
        expect(currentLocation()).toBe('/admin/events');
      },
    );

    it('takes an ADMIN to /admin/events after logging in, even when sent from /bookings', async () => {
      const { user, api } = renderApp('/bookings');
      api.auth.login.mockResolvedValue(asAdmin());

      await user.type(screen.getByLabelText('Email'), 'riya@example.com');
      await user.type(screen.getByLabelText('Password'), 'S3cure!pass');
      await user.click(screen.getByRole('button', { name: /log in/i }));

      expect(await screen.findByRole('heading', { name: 'Manage events' })).toBeInTheDocument();
      expect(currentLocation()).toBe('/admin/events');
    });

    it('logs out from the nav bar to the login page', async () => {
      const { user } = renderApp('/events', { session: asUser() });

      await user.click(
        within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
          name: 'Log out',
        }),
      );

      expect(pageHeading('Log in')).toBeInTheDocument();
      expect(currentLocation()).toBe('/login');
    });
  });

  describe('admin pages', () => {
    it('shows a USER the Forbidden page inside the app layout', () => {
      renderApp('/admin/events', { session: asUser() });

      expect(pageHeading('Admins only')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Manage events' })).not.toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
      expect(currentLocation()).toBe('/admin/events');
    });

    it('shows an ADMIN the admin page', () => {
      renderApp('/admin/events', { session: asAdmin() });

      expect(pageHeading('Manage events')).toBeInTheDocument();
    });
  });

  describe('unknown paths', () => {
    it.each([
      ['logged out', undefined],
      ['logged in', asUser()],
    ])('shows Not found when %s, with a link to the events', async (_label, session) => {
      const { user } = renderApp('/no/such/page', { session: session ?? null });

      expect(pageHeading('Page not found')).toBeInTheDocument();
      expect(currentLocation()).toBe('/no/such/page');

      await user.click(screen.getByRole('link', { name: 'Go to events' }));
      expect(currentLocation()).toBe(session ? '/events' : '/login');
    });
  });
});
