import { screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { ErrorDetail } from '../../src/api/apiError';
import { SESSION_STORAGE_KEY } from '../../src/auth/tokenStorage';
import { AdminEventsPage } from '../../src/pages/AdminEventsPage';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession, makeUser } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

async function submitWith(error: unknown) {
  const api: FakeApi = createFakeApi();
  api.events.search.mockResolvedValue([]);
  api.events.create.mockRejectedValueOnce(error);
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/admin/events" element={<AdminEventsPage />} />
    </Routes>,
    { route: '/admin/events', api, session: makeSession(makeUser({ role: 'ADMIN' })) },
  );
  const { user } = rendered;
  await screen.findByText('No upcoming events');
  await user.click(screen.getByRole('button', { name: 'New event' }));
  await user.type(field('Event code'), 'ROCK-2027');
  await user.type(field('Name'), 'Rock Night');
  await user.type(field('Venue'), 'City Arena');
  await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Category' }), 'Concert');
  await user.type(field('Date and time'), '2026-12-20T19:30');
  await user.type(field('Ticket price'), '499');
  await user.type(field('Seats available'), '100');
  await user.click(submit());
  await waitFor(() => {
    expect(submit()).toBeEnabled();
  });
  return { ...rendered, api };
}

function validationError(details: ErrorDetail[]): ApiError {
  return new ApiError({
    status: 400,
    code: 'VALIDATION_ERROR',
    message: 'Request validation failed',
    details,
  });
}

const dialog = () => screen.getByRole('dialog', { name: 'New event' });
const field = (label: string) => within(dialog()).getByLabelText(label);
const submit = () => within(dialog()).getByRole('button', { name: 'Create event' });

describe('AdminEventsPage: errors when creating', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
  });

  it('puts EVENT_CODE_TAKEN on the Event code field, with no alert', async () => {
    await submitWith(
      new ApiError({
        status: 409,
        code: 'EVENT_CODE_TAKEN',
        message: 'An event with this event code already exists',
      }),
    );

    expect(field('Event code')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Event code')).toHaveAccessibleDescription(
      'An event with this event code already exists',
    );
    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('puts VALIDATION_ERROR details on the matching fields', async () => {
    await submitWith(
      validationError([
        { path: 'dateTime', message: 'Event date and time must be in the future' },
        { path: 'ticketPrice', message: 'Ticket price must not be negative' },
      ]),
    );

    expect(field('Date and time')).toHaveAccessibleDescription(
      'Event date and time must be in the future',
    );
    expect(field('Ticket price')).toHaveAccessibleDescription('Ticket price must not be negative');
    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows details for no known field in the alert', async () => {
    await submitWith(
      validationError([{ path: 'body', message: 'Request body must be a JSON object' }]),
    );

    expect(within(dialog()).getByRole('alert')).toHaveTextContent(
      'Request body must be a JSON object',
    );
  });

  it('shows a network error in the alert and allows another try', async () => {
    const { api, user } = await submitWith(
      new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
    );
    expect(within(dialog()).getByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
    api.events.create.mockResolvedValueOnce(makeEvent({ name: 'Rock Night' }));

    await user.click(submit());

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.events.create).toHaveBeenCalledTimes(2);
  });

  it('removes the alert when the form is sent again', async () => {
    const { api, user } = await submitWith(
      new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
    );
    api.events.create.mockReturnValueOnce(new Promise(() => undefined));

    await user.click(submit());

    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains a 403 clearly and keeps the user logged in', async () => {
    await submitWith(
      new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Admin access required' }),
    );

    expect(within(dialog()).getByRole('alert')).toHaveTextContent(
      'You need an admin account to do this.',
    );
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Manage events' })).toBeInTheDocument();
  });

  it('shows a generic message for an unexpected failure', async () => {
    await submitWith(new TypeError('bad at EventFormDialog.tsx:1'));

    const alert = within(dialog()).getByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong. Please try again.');
    expect(alert).not.toHaveTextContent('EventFormDialog.tsx');
  });
});
