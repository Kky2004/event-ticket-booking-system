import { configure, getConfig, screen, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeEvent, makeMyBooking } from './helpers/factories';
import type { FakeRoute } from './helpers/renderRealApp';
import { isRequest, renderRealApp } from './helpers/renderRealApp';
import { currentLocation } from './helpers/renderWithProviders';
import { makeSession, makeUser } from './helpers/sessions';

const asha = makeSession(makeUser({ role: 'USER', name: 'Asha' }));
const riya = makeSession(
  makeUser({ role: 'ADMIN', name: 'Riya Admin', email: 'riya@example.com' }),
);

/** A small fake backend: login answers with the given session; lists answer with one item. */
function backend(session = asha): FakeRoute {
  return (request) => {
    if (isRequest(request, 'POST', '/auth/login')) {
      return { status: 200, data: session };
    }
    if (isRequest(request, 'GET', '/events/search')) {
      return { status: 200, data: { events: [makeEvent({ name: 'Rock Night' })] } };
    }
    if (isRequest(request, 'GET', '/bookings/me')) {
      const booking = makeMyBooking();
      return {
        status: 200,
        data: { bookings: [{ ...booking, event: { ...booking.event, name: 'Jazz Evening' } }] },
      };
    }
    return undefined;
  };
}

const nav = () => screen.getByRole('navigation', { name: 'Main' });

/** The first nav link with this name (the bar; the phone menu may repeat it). */
function navLink(name: string): HTMLElement {
  const [link] = within(nav()).getAllByRole('link', { name });
  if (link === undefined) throw new Error(`no ${name} link`);
  return link;
}

async function logIn(user: ReturnType<typeof renderRealApp>['user'], email = 'asha@example.com') {
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), 'S3cure!pass');
  await user.click(screen.getByRole('button', { name: /log in/i }));
}

// The whole app (real client, login form, route changes) is slower than one page; under a full,
// parallel test run a find* query can need more than the default 1 s.
const defaultTimeout = getConfig().asyncUtilTimeout;
beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
});
afterAll(() => {
  configure({ asyncUtilTimeout: defaultTimeout });
});

describe('the wired app (real API client on a fake network)', () => {
  it('logs in, shows the events, then My Bookings, sending the token', async () => {
    const { user, requests } = renderRealApp('/', backend());
    expect(currentLocation()).toBe('/login');

    await logIn(user);

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(currentLocation()).toBe('/events');
    expect(within(nav()).getByText('Asha')).toBeInTheDocument();

    await user.click(navLink('My Bookings'));

    expect(await screen.findByText('Jazz Evening')).toBeInTheDocument();
    expect(currentLocation()).toBe('/bookings');
    const login = requests.find((request) => request.url === '/auth/login');
    expect(login?.authorization).toBeUndefined();
    const mine = requests.find((request) => request.url === '/bookings/me');
    expect(mine?.authorization).toBe(`Bearer ${asha.token}`);
    expect(mine?.fullUrl).toBe('/api/bookings/me');
  });

  it('takes an admin straight to Manage events, with only the Admin link', async () => {
    const { user, requests } = renderRealApp('/login', backend(riya));

    await logIn(user, 'riya@example.com');

    expect(
      await within(screen.getByRole('main')).findByRole('heading', {
        level: 1,
        name: 'Manage events',
      }),
    ).toBeInTheDocument();
    expect(currentLocation()).toBe('/admin/events');
    expect(await screen.findByRole('table', { name: 'Events' })).toHaveTextContent('Rock Night');
    expect(
      within(nav())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Event Tickets', 'Admin']);
    expect(navLink('Admin')).toHaveAttribute('aria-current', 'page');
    expect(requests.some((request) => request.url === '/bookings/me')).toBe(false);
  });

  it('shows no Admin link to a user', async () => {
    const { user } = renderRealApp('/login', backend());

    await logIn(user);
    await screen.findByText('Rock Night');

    expect(within(nav()).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('restores a saved session on load and keeps a logged-in user off /login', async () => {
    renderRealApp('/login', backend(), asha);

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(currentLocation()).toBe('/events');
  });

  it('logs out: the session is gone, so / leads to /login again', async () => {
    const { user } = renderRealApp('/events', backend(), asha);
    await screen.findByText('Rock Night');

    await user.click(within(nav()).getByRole('button', { name: 'Log out' }));

    expect(currentLocation()).toBe('/login');
    expect(localStorage.length).toBe(0);
  });
});
