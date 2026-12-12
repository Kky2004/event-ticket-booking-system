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

const rockNight = makeEvent({ id: 'e1', name: 'Rock Night', seatsAvailable: 42 });
const summit = makeEvent({ id: 'e2', eventCode: 'TECH-1', name: 'Tech Summit', seatsAvailable: 7 });

async function openAddSeats(api: FakeApi) {
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/admin/events" element={<AdminEventsPage />} />
    </Routes>,
    { route: '/admin/events', api, session: makeSession(makeUser({ role: 'ADMIN' })) },
  );
  const addSeatsButton = within(await rowOf('Rock Night')).getByRole('button', {
    name: 'Add seats',
  });
  await rendered.user.click(addSeatsButton);
  return { ...rendered, addSeatsButton };
}

async function rowOf(name: string): Promise<HTMLElement> {
  const table = await screen.findByRole('table', { name: 'Events' });
  const row = within(table)
    .getAllByRole('row')
    .find((candidate) => within(candidate).queryByText(name) !== null);
  if (row === undefined) throw new Error(`no row for ${name}`);
  return row;
}

function seatsCell(row: HTMLElement): HTMLElement {
  const cell = within(row).getAllByRole('cell')[4];
  if (cell === undefined) throw new Error('no seats cell');
  return cell;
}

function apiListing(...replies: Event[][]): FakeApi {
  const api = createFakeApi();
  for (const reply of replies) {
    api.events.search.mockResolvedValueOnce(reply);
  }
  return api;
}

const dialog = () => screen.getByRole('dialog', { name: 'Add seats' });
const seatsField = () => within(dialog()).getByLabelText('Seats to add');
const submit = () => within(dialog()).getByRole('button', { name: 'Add seats' });

type User = Awaited<ReturnType<typeof openAddSeats>>['user'];

async function enter(user: User, value: string) {
  await user.clear(seatsField());
  await user.click(seatsField());
  await user.paste(value);
}

describe('AdminEventsPage: add seats', () => {
  it('opens "Add seats" for the row, showing the current count, focus on the field', async () => {
    await openAddSeats(apiListing([rockNight, summit]));

    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    expect(dialog()).toHaveTextContent('Rock Night has 42 seats available.');
    expect(seatsField()).toHaveFocus();
    expect(seatsField()).toHaveAttribute('inputmode', 'numeric');
    expect(seatsField()).toHaveValue('');
  });

  it('Cancel closes it without a request, focus back on Add seats', async () => {
    const api = apiListing([rockNight, summit]);
    const { user, addSeatsButton } = await openAddSeats(api);

    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(addSeatsButton).toHaveFocus();
    expect(api.events.addSeats).not.toHaveBeenCalled();
  });

  it.each([
    ['', 'Seats to add is required'],
    ['0', 'Seats must be a whole number from 1 to 2147483647'],
    ['-3', 'Seats must be a whole number from 1 to 2147483647'],
    ['2.5', 'Seats must be a whole number from 1 to 2147483647'],
    ['ten', 'Seats must be a whole number from 1 to 2147483647'],
    ['2147483648', 'Seats must be a whole number from 1 to 2147483647'],
    ['2147483606', 'Adding these seats would exceed the maximum number of seats for an event'],
  ])('rejects "%s" and sends nothing', async (value, message) => {
    const api = apiListing([rockNight, summit]);
    const { user } = await openAddSeats(api);

    if (value !== '') await enter(user, value);
    await user.click(submit());

    expect(seatsField()).toHaveAttribute('aria-invalid', 'true');
    expect(seatsField()).toHaveAccessibleDescription(message);
    expect(api.events.addSeats).not.toHaveBeenCalled();
  });

  it('accepts the largest number that still fits (2147483647 - 42)', async () => {
    const api = apiListing([rockNight, summit]);
    api.events.addSeats.mockReturnValue(new Promise<Event>(() => undefined));
    const { user } = await openAddSeats(api);

    await enter(user, ' 2147483605 ');
    await user.click(submit());

    expect(api.events.addSeats).toHaveBeenCalledWith('e1', 2147483605);
  });

  it("adds: closes, updates the row's count at once, shows a toast and reloads", async () => {
    const reload = deferred<Event[]>();
    const api = apiListing([rockNight, summit]);
    api.events.search.mockReturnValueOnce(reload.promise);
    api.events.addSeats.mockResolvedValue({ ...rockNight, seatsAvailable: 50 });
    const { user, addSeatsButton } = await openAddSeats(api);

    await enter(user, '8');
    await user.click(submit());

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.events.addSeats).toHaveBeenCalledWith('e1', 8);
    expect(seatsCell(await rowOf('Rock Night'))).toHaveTextContent('50');
    expect(seatsCell(await rowOf('Tech Summit'))).toHaveTextContent('7');
    expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent(
      'Added 8 seats to Rock Night. It now has 50 seats.',
    );
    expect(addSeatsButton).toHaveFocus();
    expect(api.events.search).toHaveBeenCalledTimes(2);
    await act(async () => {
      reload.resolve([{ ...rockNight, seatsAvailable: 49 }, summit]);
      await reload.promise;
    });
    expect(seatsCell(await rowOf('Rock Night'))).toHaveTextContent('49');
  });

  it('says "1 seat" for a single seat', async () => {
    const api = apiListing([rockNight, summit], [rockNight, summit]);
    api.events.addSeats.mockResolvedValue({ ...rockNight, seatsAvailable: 43 });
    const { user } = await openAddSeats(api);

    await enter(user, '1');
    await user.click(submit());

    expect(
      await screen.findByText('Added 1 seat to Rock Night. It now has 43 seats.'),
    ).toBeInTheDocument();
  });

  it('disables the button while sending, so a second click sends nothing', async () => {
    const request = deferred<Event>();
    const api = apiListing([rockNight, summit], [rockNight, summit]);
    api.events.addSeats.mockReturnValue(request.promise);
    const { user } = await openAddSeats(api);

    await enter(user, '5');
    await user.click(submit());

    const pending = within(dialog()).getByRole('button', { name: /adding…/i });
    expect(pending).toBeDisabled();
    await user.click(pending);
    expect(api.events.addSeats).toHaveBeenCalledTimes(1);
    await act(async () => {
      request.resolve({ ...rockNight, seatsAvailable: 47 });
      await request.promise;
    });
  });

  it.each([
    ['INVALID_SEATS', 'Seats must be a whole number from 1 to 2147483647'],
    [
      'SEATS_LIMIT_EXCEEDED',
      'Adding these seats would exceed the maximum number of seats for an event',
    ],
  ])('shows %s from the server on the field in the dialog', async (code, message) => {
    const api = apiListing([rockNight, summit]);
    api.events.addSeats.mockRejectedValue(
      new ApiError({ status: 400, code, message, details: [{ path: 'seats', message }] }),
    );
    const { user } = await openAddSeats(api);

    await enter(user, '5');
    await user.click(submit());

    await waitFor(() => {
      expect(seatsField()).toHaveAccessibleDescription(message);
    });
    expect(seatsField()).toHaveAttribute('aria-invalid', 'true');
    expect(seatsCell(await rowOf('Rock Night'))).toHaveTextContent('42');
  });

  it('explains a 404 and reloads the list', async () => {
    const api = apiListing([rockNight, summit], [summit]);
    api.events.addSeats.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Event not found' }),
    );
    const { user } = await openAddSeats(api);

    await enter(user, '5');
    await user.click(submit());

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'This event no longer exists. The list has been refreshed.',
    );
    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });
  });

  it('explains a 403 without logging out', async () => {
    const api = apiListing([rockNight, summit]);
    api.events.addSeats.mockRejectedValue(
      new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Admin access required' }),
    );
    const { user } = await openAddSeats(api);

    await enter(user, '5');
    await user.click(submit());

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'You need an admin account to do this.',
    );
  });

  it('lets a network error be retried', async () => {
    const api = apiListing([rockNight, summit], [rockNight, summit]);
    api.events.addSeats
      .mockRejectedValueOnce(
        new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
      )
      .mockResolvedValueOnce({ ...rockNight, seatsAvailable: 47 });
    const { user } = await openAddSeats(api);
    await enter(user, '5');

    await user.click(submit());
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
    await user.click(submit());

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.events.addSeats).toHaveBeenCalledTimes(2);
  });
});
