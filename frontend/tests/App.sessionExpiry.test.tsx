import { configure, getConfig, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FakeReply } from './helpers/fakeAdapter';
import { deferred } from './helpers/deferred';
import { makeEvent, makeMyBooking } from './helpers/factories';
import type { FakeRoute } from './helpers/renderRealApp';
import { isRequest, renderRealApp } from './helpers/renderRealApp';
import { currentLocation } from './helpers/renderWithProviders';
import { makeSession, makeUser } from './helpers/sessions';

const asha = makeSession(makeUser({ role: 'USER', name: 'Asha' }));
const riya = makeSession(
  makeUser({ role: 'ADMIN', name: 'Riya Admin', email: 'riya@example.com' }),
);
const rockNight = makeEvent({ id: 'e1', name: 'Rock Night' });
const booking = makeMyBooking();

const EXPIRED: FakeReply = {
  status: 401,
  data: { error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } },
};
const NOTICE = 'Your session has expired. Please log in again.';

/**
 * A fake backend whose token check fails for the old session's token on `failing` requests,
 * and which logs in as `relogin`.
 */
function backend(failing: (method: string, url: string) => boolean, relogin = asha): FakeRoute {
  // One token per backend: it embeds `exp` in seconds, so making it again later could differ.
  const reloginToken = freshToken(relogin);
  return (request) => {
    if (isRequest(request, 'POST', '/auth/login')) {
      return { status: 200, data: { ...relogin, token: reloginToken } };
    }
    const oldToken = request.authorization !== `Bearer ${reloginToken}`;
    if (
      request.authorization !== undefined &&
      oldToken &&
      failing(request.method, request.url ?? '')
    ) {
      return EXPIRED;
    }
    if (isRequest(request, 'GET', '/events/search')) {
      return { status: 200, data: { events: [rockNight] } };
    }
    if (isRequest(request, 'GET', '/bookings/me')) {
      return { status: 200, data: { bookings: [booking] } };
    }
    return undefined;
  };
}

/** The token the backend hands out on re-login (different from the expired one). */
function freshToken(session: typeof asha): string {
  return makeSession(session.user, new Date(Date.now() + 2 * 60 * 60 * 1000)).token;
}

type User = ReturnType<typeof renderRealApp>['user'];

async function expectExpiredLogin() {
  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(currentLocation()).toBe('/login');
  expect(screen.getByText(NOTICE)).toBeInTheDocument();
  expect(localStorage.length).toBe(0);
}

async function logInAgain(user: User, email = 'asha@example.com') {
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

describe('a 401 during a page action (session expired)', () => {
  it('booking: logs out, explains it, and after login returns to the same search', async () => {
    const { user } = renderRealApp(
      '/events?name=rock',
      backend((method, url) => method === 'POST' && url === '/events/e1/book'),
      asha,
    );
    await user.click(await screen.findByRole('button', { name: 'Book' }));
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));

    await expectExpiredLogin();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await logInAgain(user);

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(currentLocation()).toBe('/events?name=rock');
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  it('cancelling: logs out and after login returns to My Bookings', async () => {
    const { user } = renderRealApp(
      '/bookings',
      backend((method, url) => method === 'POST' && url.endsWith('/cancel')),
      asha,
    );
    await user.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    await expectExpiredLogin();
    await logInAgain(user);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'My bookings' }),
    ).toBeInTheDocument();
    expect(currentLocation()).toBe('/bookings');
  });

  it('admin delete: logs out and after login returns to Manage events', async () => {
    const { user } = renderRealApp(
      '/admin/events',
      backend((method, url) => method === 'DELETE' && url === '/events/e1', riya),
      riya,
    );
    const table = await screen.findByRole('table', { name: 'Events' });
    await user.click(within(table).getByRole('button', { name: 'Delete' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete event' }),
    );

    await expectExpiredLogin();
    await logInAgain(user, 'riya@example.com');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Manage events' }),
    ).toBeInTheDocument();
    expect(currentLocation()).toBe('/admin/events');
  });

  it('loading a page: logs out and after login shows that page', async () => {
    const { user } = renderRealApp(
      '/bookings',
      backend((method, url) => method === 'GET' && url === '/bookings/me'),
      asha,
    );

    await expectExpiredLogin();
    await logInAgain(user);

    expect(await screen.findByText(booking.event.name)).toBeInTheDocument();
    expect(currentLocation()).toBe('/bookings');
  });

  it('a late 401 for a request sent with the old token does not log out the new session', async () => {
    const lateAnswer = deferred<FakeReply>();
    let searches = 0;
    const { user } = renderRealApp(
      '/events',
      (request) => {
        if (isRequest(request, 'POST', '/auth/login')) {
          return { status: 200, data: { ...asha, token: freshToken(asha) } };
        }
        if (isRequest(request, 'GET', '/events/search')) {
          searches += 1;
          return searches === 1
            ? lateAnswer.promise
            : { status: 200, data: { events: [rockNight] } };
        }
        return undefined;
      },
      asha,
    );
    const nav = () => screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(nav()).getByRole('button', { name: 'Log out' }));
    await logInAgain(user);
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();

    lateAnswer.resolve(EXPIRED);
    await lateAnswer.promise;

    await waitFor(() => {
      expect(currentLocation()).toBe('/events');
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(currentLocation()).toBe('/events');
    expect(within(nav()).getByText('Asha')).toBeInTheDocument();
    expect(localStorage.length).toBe(1);
  });
});
