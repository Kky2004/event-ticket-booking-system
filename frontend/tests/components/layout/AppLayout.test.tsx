import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SESSION_STORAGE_KEY } from '../../../src/auth/tokenStorage';
import { AppLayout } from '../../../src/components/layout/AppLayout';
import { makeSession, makeUser } from '../../helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  renderWithProviders,
} from '../../helpers/renderWithProviders';

function renderLayout(
  role: 'USER' | 'ADMIN',
  route = role === 'ADMIN' ? '/admin/events' : '/events',
) {
  const name = role === 'ADMIN' ? 'Riya Admin' : 'Asha';
  return renderWithProviders(
    <>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/events" element={<h1>Events page</h1>} />
          <Route path="/bookings" element={<h1>Bookings page</h1>} />
          <Route path="/admin/events" element={<h1>Admin page</h1>} />
        </Route>
        <Route path="/login" element={<h1>Login page</h1>} />
      </Routes>
      <LocationDisplay />
    </>,
    { route, session: makeSession(makeUser({ role, name })) },
  );
}

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });
const menuButton = () => screen.getByRole('button', { name: /(open|close) menu/i });

describe('AppLayout', () => {
  it('renders the page inside the main landmark', () => {
    renderLayout('USER');

    expect(
      within(screen.getByRole('main')).getByRole('heading', { name: 'Events page' }),
    ).toBeInTheDocument();
  });

  describe('NavBar', () => {
    it('has a brand link to the events page', async () => {
      const { user } = renderLayout('USER', '/bookings');

      await user.click(within(mainNav()).getByRole('link', { name: 'Event Tickets' }));

      expect(currentLocation()).toBe('/events');
    });

    it('has a brand link to the admin page for an ADMIN', () => {
      renderLayout('ADMIN');

      expect(within(mainNav()).getByRole('link', { name: 'Event Tickets' })).toHaveAttribute(
        'href',
        '/admin/events',
      );
    });

    it("shows the user's name and a User badge", () => {
      renderLayout('USER');

      const signedIn = within(mainNav()).getByRole('group', { name: 'Signed in user' });
      expect(within(signedIn).getByText('Asha')).toBeInTheDocument();
      expect(within(signedIn).getByText('User')).toBeInTheDocument();
    });

    it('shows an Admin badge for an admin', () => {
      renderLayout('ADMIN');

      const signedIn = within(mainNav()).getByRole('group', { name: 'Signed in user' });
      expect(within(signedIn).getByText('Riya Admin')).toBeInTheDocument();
      expect(within(signedIn).getByText('Admin')).toBeInTheDocument();
    });

    it('links to Events and My Bookings, but not Admin, for a USER', () => {
      renderLayout('USER');

      expect(within(mainNav()).getByRole('link', { name: 'Events' })).toHaveAttribute(
        'href',
        '/events',
      );
      expect(within(mainNav()).getByRole('link', { name: 'My Bookings' })).toHaveAttribute(
        'href',
        '/bookings',
      );
      expect(within(mainNav()).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    });

    it('links only to Admin for an ADMIN (no Events or My Bookings)', () => {
      renderLayout('ADMIN');

      expect(within(mainNav()).getByRole('link', { name: 'Admin' })).toHaveAttribute(
        'href',
        '/admin/events',
      );
      expect(within(mainNav()).queryByRole('link', { name: 'Events' })).not.toBeInTheDocument();
      expect(
        within(mainNav()).queryByRole('link', { name: 'My Bookings' }),
      ).not.toBeInTheDocument();
      expect(within(mainNav()).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    });

    it('marks the link of the current page with aria-current', () => {
      renderLayout('USER', '/bookings');

      expect(within(mainNav()).getByRole('link', { name: 'My Bookings' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(within(mainNav()).getByRole('link', { name: 'Events' })).not.toHaveAttribute(
        'aria-current',
      );
    });

    it('navigates with the page links', async () => {
      const { user } = renderLayout('USER');

      await user.click(within(mainNav()).getByRole('link', { name: 'My Bookings' }));

      expect(screen.getByRole('heading', { name: 'Bookings page' })).toBeInTheDocument();
    });

    it('logs out: clears the session and goes to /login', async () => {
      const { user } = renderLayout('USER', '/bookings');

      await user.click(within(mainNav()).getByRole('button', { name: 'Log out' }));

      expect(screen.getByRole('heading', { name: 'Login page' })).toBeInTheDocument();
      expect(currentLocation()).toBe('/login');
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });
  });

  describe('mobile menu', () => {
    it('starts closed, with a labelled toggle that controls the menu', () => {
      renderLayout('USER');

      expect(menuButton()).toHaveAccessibleName('Open menu');
      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
      expect(menuButton()).toHaveAttribute('aria-controls');
      expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument();
    });

    it('opens with the page links, the user and Log out', async () => {
      const { user } = renderLayout('USER');

      await user.click(menuButton());

      const mobile = screen.getByRole('navigation', { name: 'Mobile' });
      expect(menuButton()).toHaveAccessibleName('Close menu');
      expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
      expect(menuButton().getAttribute('aria-controls')).toBe(mobile.id);
      for (const name of ['Events', 'My Bookings']) {
        expect(within(mobile).getByRole('link', { name })).toBeInTheDocument();
      }
      expect(within(mobile).getByText('Asha')).toBeInTheDocument();
      expect(within(mobile).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    });

    it('shows an ADMIN only the Admin link, the user and Log out', async () => {
      const { user } = renderLayout('ADMIN');

      await user.click(menuButton());

      const mobile = screen.getByRole('navigation', { name: 'Mobile' });
      expect(
        within(mobile)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Admin']);
      expect(within(mobile).getByText('Riya Admin')).toBeInTheDocument();
      expect(within(mobile).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    });

    it('has no Admin link for a USER', async () => {
      const { user } = renderLayout('USER');

      await user.click(menuButton());

      const mobile = screen.getByRole('navigation', { name: 'Mobile' });
      expect(within(mobile).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    });

    it('closes after choosing a link, and navigates', async () => {
      const { user } = renderLayout('USER');
      await user.click(menuButton());

      await user.click(
        within(screen.getByRole('navigation', { name: 'Mobile' })).getByRole('link', {
          name: 'My Bookings',
        }),
      );

      expect(screen.getByRole('heading', { name: 'Bookings page' })).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument();
      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    });

    it('closes with the toggle and with Escape', async () => {
      const { user } = renderLayout('USER');

      await user.click(menuButton());
      await user.click(menuButton());
      expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument();

      await user.click(menuButton());
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument();
    });

    it('logs out from the mobile menu', async () => {
      const { user } = renderLayout('USER');
      await user.click(menuButton());

      await user.click(
        within(screen.getByRole('navigation', { name: 'Mobile' })).getByRole('button', {
          name: 'Log out',
        }),
      );

      expect(currentLocation()).toBe('/login');
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });
  });
});
