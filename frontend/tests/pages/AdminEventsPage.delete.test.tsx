import { act, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { Event } from '../../src/api/types';
import { AdminEventsPage } from '../../src/pages/AdminEventsPage';
import { deferred } from '../helpers/deferred';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession, makeUser } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

const rockNight = makeEvent({ id: 'e1', eventCode: 'ROCK-2026', name: 'Rock Night' });
const summit = makeEvent({ id: 'e2', eventCode: 'TECH-1', name: 'Tech Summit' });

async function openDelete(api: FakeApi) {
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/admin/events" element={<AdminEventsPage />} />
    </Routes>,
    { route: '/admin/events', api, session: makeSession(makeUser({ role: 'ADMIN' })) },
  );
  const deleteButton = within(await rowOf('Rock Night')).getByRole('button', { name: 'Delete' });
  await rendered.user.click(deleteButton);
  return { ...rendered, deleteButton };
}

async function rowOf(name: string): Promise<HTMLElement> {
  const table = await screen.findByRole('table', { name: 'Events' });
  const row = within(table)
    .getAllByRole('row')
    .find((candidate) => within(candidate).queryByText(name) !== null);
  if (row === undefined) throw new Error(`no row for ${name}`);
  return row;
}

function apiListing(...replies: Event[][]): FakeApi {
  const api = createFakeApi();
  for (const reply of replies) {
    api.events.search.mockResolvedValueOnce(reply);
  }
  return api;
}

const dialog = () => screen.getByRole('dialog', { name: 'Delete event' });
const confirmDelete = () => within(dialog()).getByRole('button', { name: 'Delete event' });
const keep = () => within(dialog()).getByRole('button', { name: 'Keep event' });
const tableText = () => screen.getByRole('table', { name: 'Events' }).textContent;

describe('AdminEventsPage: delete an event', () => {
  it('asks for confirmation naming the event, focus on "Keep event"', async () => {
    await openDelete(apiListing([rockNight, summit]));

    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    expect(dialog()).toHaveTextContent('Delete Rock Night (ROCK-2026)? This cannot be undone.');
    expect(keep()).toHaveFocus();
  });

  it('"Keep event" closes it without a request, focus back on Delete', async () => {
    const api = apiListing([rockNight, summit]);
    const { user, deleteButton } = await openDelete(api);

    await user.click(keep());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deleteButton).toHaveFocus();
    expect(api.events.remove).not.toHaveBeenCalled();
  });

  it('deletes: removes the row at once, shows a toast and reloads the list', async () => {
    const reload = deferred<Event[]>();
    const api = apiListing([rockNight, summit]);
    api.events.search.mockReturnValueOnce(reload.promise);
    api.events.remove.mockResolvedValue(undefined);
    const { user } = await openDelete(api);

    await user.click(confirmDelete());

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.events.remove).toHaveBeenCalledWith('e1');
    expect(tableText()).not.toContain('Rock Night');
    expect(tableText()).toContain('Tech Summit');
    expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent(
      'Deleted Rock Night.',
    );
    expect(api.events.search).toHaveBeenCalledTimes(2);
    await act(async () => {
      reload.resolve([summit]);
      await reload.promise;
    });
    expect(tableText()).not.toContain('Rock Night');
  });

  it('moves focus to the page heading, since the deleted row is gone', async () => {
    const api = apiListing([rockNight, summit], [summit]);
    api.events.remove.mockResolvedValue(undefined);
    const { user } = await openDelete(api);

    await user.click(confirmDelete());

    const heading = screen.getByRole('heading', { level: 1, name: 'Manage events' });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    expect(heading).toHaveAttribute('tabindex', '-1');
  });

  it('disables "Delete event" while deleting, so a second click sends nothing', async () => {
    const request = deferred<undefined>();
    const api = apiListing([rockNight, summit], [summit]);
    api.events.remove.mockReturnValue(request.promise);
    const { user } = await openDelete(api);

    await user.click(confirmDelete());

    const pending = within(dialog()).getByRole('button', { name: /deleting…/i });
    expect(pending).toBeDisabled();
    await user.click(pending);
    expect(api.events.remove).toHaveBeenCalledTimes(1);
    await act(async () => {
      request.resolve(undefined);
      await request.promise;
    });
  });

  it('shows EVENT_HAS_BOOKINGS in the dialog and keeps the row', async () => {
    const api = apiListing([rockNight, summit]);
    api.events.remove.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'EVENT_HAS_BOOKINGS',
        message: 'This event has bookings and cannot be deleted',
      }),
    );
    const { user } = await openDelete(api);

    await user.click(confirmDelete());

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'This event has bookings and cannot be deleted',
    );
    expect(confirmDelete()).toBeDisabled();
    expect(tableText()).toContain('Rock Night');
  });

  it('explains a 404 and reloads the list', async () => {
    const api = apiListing([rockNight, summit], [summit]);
    api.events.remove.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Event not found' }),
    );
    const { user } = await openDelete(api);

    await user.click(confirmDelete());

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'This event no longer exists. The list has been refreshed.',
    );
    expect(confirmDelete()).toBeDisabled();
    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });
  });

  it('explains a 403 without logging out', async () => {
    const api = apiListing([rockNight, summit]);
    api.events.remove.mockRejectedValue(
      new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Admin access required' }),
    );
    const { user } = await openDelete(api);

    await user.click(confirmDelete());

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'You need an admin account to do this.',
    );
  });

  it('lets a network error be retried', async () => {
    const api = apiListing([rockNight, summit], [summit]);
    api.events.remove
      .mockRejectedValueOnce(
        new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
      )
      .mockResolvedValueOnce(undefined);
    const { user } = await openDelete(api);

    await user.click(confirmDelete());
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
    expect(confirmDelete()).toBeEnabled();

    await user.click(confirmDelete());

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.events.remove).toHaveBeenCalledTimes(2);
  });
});
