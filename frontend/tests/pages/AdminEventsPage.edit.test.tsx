import { act, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/apiError';
import type { Event } from '../../src/api/types';
import { AdminEventsPage } from '../../src/pages/AdminEventsPage';
import { deferred } from '../helpers/deferred';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession, makeUser } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

const rockNight = makeEvent({
  id: 'e1',
  eventCode: 'ROCK-2026',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  dateTime: '2026-12-20T14:00:00.000Z',
  ticketPrice: 1234.5,
  seatsAvailable: 42,
});

async function openEdit(api: FakeApi = apiListing([rockNight], [rockNight])) {
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/admin/events" element={<AdminEventsPage />} />
    </Routes>,
    { route: '/admin/events', api, session: makeSession(makeUser({ role: 'ADMIN' })) },
  );
  const table = await screen.findByRole('table', { name: 'Events' });
  const row = within(table).getAllByRole('row')[1];
  if (row === undefined) throw new Error('no row');
  const editButton = within(row).getByRole('button', { name: 'Edit' });
  await rendered.user.click(editButton);
  return { ...rendered, api, editButton };
}

function apiListing(...replies: Event[][]): FakeApi {
  const api = createFakeApi();
  for (const reply of replies) {
    api.events.search.mockResolvedValueOnce(reply);
  }
  return api;
}

const dialog = () => screen.getByRole('dialog', { name: 'Edit event' });
const field = (label: string) => within(dialog()).getByLabelText(label);
const category = () => within(dialog()).getByRole('combobox', { name: 'Category' });
const save = () => within(dialog()).getByRole('button', { name: 'Save changes' });

type User = Awaited<ReturnType<typeof openEdit>>['user'];

async function replace(user: User, label: string, value: string) {
  await user.clear(field(label));
  await user.click(field(label));
  await user.paste(value);
}

describe('AdminEventsPage: edit an event', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
  });

  it('opens "Edit event" filled from the row, without a seats field', async () => {
    await openEdit();

    expect(field('Event code')).toHaveValue('ROCK-2026');
    expect(field('Name')).toHaveValue('Rock Night');
    expect(field('Venue')).toHaveValue('City Arena');
    expect(category()).toHaveValue('CONCERT');
    expect(field('Date and time')).toHaveValue('2026-12-20T19:30');
    expect(field('Ticket price')).toHaveValue('1234.50');
    expect(within(dialog()).queryByLabelText('Seats available')).not.toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Seats change only through Add seats and bookings.');
    expect(field('Event code')).toHaveFocus();
  });

  it('disables "Save changes" until something changes, and again when it is changed back', async () => {
    const { user } = await openEdit();
    expect(save()).toBeDisabled();

    await user.type(field('Name'), '!');
    expect(save()).toBeEnabled();

    await user.type(field('Name'), '{Backspace}');
    expect(save()).toBeDisabled();
  });

  it('counts only real changes: spaces around text and the same price do not count', async () => {
    const { user } = await openEdit();

    await replace(user, 'Name', '  Rock Night ');
    await replace(user, 'Ticket price', '1234.5');

    expect(save()).toBeDisabled();
  });

  it('sends only the changed fields', async () => {
    const api = apiListing([rockNight], [rockNight]);
    api.events.update.mockResolvedValue({ ...rockNight, name: 'Rock Night II', ticketPrice: 999 });
    const { user } = await openEdit(api);

    await replace(user, 'Name', ' Rock Night II ');
    await replace(user, 'Ticket price', '999');
    await user.click(save());

    expect(api.events.update).toHaveBeenCalledTimes(1);
    expect(api.events.update).toHaveBeenCalledWith('e1', {
      name: 'Rock Night II',
      ticketPrice: 999,
    });
  });

  it('sends a changed date and time as ISO, and a changed category', async () => {
    const api = apiListing([rockNight], [rockNight]);
    api.events.update.mockResolvedValue(rockNight);
    const { user } = await openEdit(api);

    await replace(user, 'Date and time', '2026-12-21T20:00');
    await user.selectOptions(category(), 'Theatre');
    await user.click(save());

    expect(api.events.update).toHaveBeenCalledWith('e1', {
      category: 'THEATRE',
      dateTime: '2026-12-21T14:30:00.000Z',
    });
  });

  it('checks the changed values like the backend', async () => {
    const api = apiListing([rockNight]);
    const { user } = await openEdit(api);

    await replace(user, 'Ticket price', '1.234');
    await replace(user, 'Date and time', '2026-12-01T10:00');
    await user.click(save());

    expect(field('Ticket price')).toHaveAccessibleDescription(
      'Ticket price must be a number with at most 2 decimal places, e.g. 19.99',
    );
    expect(field('Date and time')).toHaveAccessibleDescription(
      'Event date and time must be in the future',
    );
    expect(api.events.update).not.toHaveBeenCalled();
  });

  it('on success closes, shows a toast, refreshes the list and returns focus to Edit', async () => {
    const renamed = { ...rockNight, name: 'Rock Night II' };
    const api = apiListing([rockNight], [renamed]);
    api.events.update.mockResolvedValue(renamed);
    const { user, editButton } = await openEdit(api);

    await replace(user, 'Name', 'Rock Night II');
    await user.click(save());

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent(
      'Saved Rock Night II.',
    );
    expect(await within(screen.getByRole('table')).findByText('Rock Night II')).toBeInTheDocument();
    expect(api.events.search).toHaveBeenCalledTimes(2);
    expect(editButton).toHaveFocus();
  });

  it('disables the button while saving, so a second click sends nothing', async () => {
    const request = deferred<Event>();
    const api = apiListing([rockNight], [rockNight]);
    api.events.update.mockReturnValue(request.promise);
    const { user } = await openEdit(api);

    await user.type(field('Name'), '!');
    await user.click(save());

    const pending = within(dialog()).getByRole('button', { name: /saving…/i });
    expect(pending).toBeDisabled();
    await user.click(pending);
    expect(api.events.update).toHaveBeenCalledTimes(1);
    await act(async () => {
      request.resolve(rockNight);
      await request.promise;
    });
  });

  it('puts EVENT_CODE_TAKEN on the Event code field', async () => {
    const api = apiListing([rockNight]);
    api.events.update.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'EVENT_CODE_TAKEN',
        message: 'An event with this event code already exists',
      }),
    );
    const { user } = await openEdit(api);

    await replace(user, 'Event code', 'TAKEN-1');
    await user.click(save());

    expect(
      await within(dialog()).findByText('An event with this event code already exists'),
    ).toBeInTheDocument();
    expect(field('Event code')).toHaveAttribute('aria-invalid', 'true');
  });

  it('explains a 404 and refreshes the list', async () => {
    const api = apiListing([rockNight], []);
    api.events.update.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Event not found' }),
    );
    const { user } = await openEdit(api);

    await user.type(field('Name'), '!');
    await user.click(save());

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'This event no longer exists. The list has been refreshed.',
    );
    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });
  });

  it('explains a 403 without logging out', async () => {
    const api = apiListing([rockNight]);
    api.events.update.mockRejectedValue(
      new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Admin access required' }),
    );
    const { user } = await openEdit(api);

    await user.type(field('Name'), '!');
    await user.click(save());

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'You need an admin account to do this.',
    );
  });
});
