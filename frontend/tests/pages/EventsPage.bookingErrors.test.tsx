import { screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { Booking, Event } from '../../src/api/types';
import { EventsPage } from '../../src/pages/EventsPage';
import { deferred } from '../helpers/deferred';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

const rockNight = makeEvent({
  id: 'e1',
  name: 'Rock Night',
  ticketPrice: 499,
  seatsAvailable: 5,
  dateTime: '2099-12-20T14:00:00.000Z',
});

const insufficientSeats = new ApiError({
  status: 400,
  code: 'INSUFFICIENT_SEATS',
  message: 'Not enough seats available for this booking',
  details: [{ path: 'tickets', message: 'Not enough seats available for this booking' }],
});
const alreadyStarted = new ApiError({
  status: 400,
  code: 'EVENT_ALREADY_STARTED',
  message: 'This event has already started',
});
const notFound = new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Event not found' });
const invalidTickets = new ApiError({
  status: 400,
  code: 'INVALID_TICKETS',
  message: 'Tickets must be a whole number from 1 to 2147483647',
  details: [{ path: 'tickets', message: 'Tickets must be a whole number from 1 to 2147483647' }],
});
const networkError = new ApiError({
  status: null,
  code: NETWORK_ERROR,
  message: NETWORK_ERROR_MESSAGE,
});

async function bookAndFail(error: unknown, reloaded: Event[] = [rockNight], extraTickets = 0) {
  const api: FakeApi = createFakeApi();
  api.events.search.mockResolvedValueOnce([rockNight]).mockResolvedValue(reloaded);
  api.bookings.book.mockRejectedValueOnce(error);
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/events" element={<EventsPage />} />
    </Routes>,
    { route: '/events', api, session: makeSession() },
  );
  const card = await screen.findByRole('article', { name: 'Rock Night' });
  await rendered.user.click(within(card).getByRole('button', { name: 'Book' }));
  for (let i = 0; i < extraTickets; i += 1) {
    await rendered.user.click(screen.getByRole('button', { name: 'Add a ticket' }));
  }
  await rendered.user.click(screen.getByRole('button', { name: 'Confirm booking' }));
  const alert = await within(dialog()).findByRole('alert');
  return { ...rendered, alert };
}

const dialog = () => screen.getByRole('dialog', { name: 'Book tickets' });
const confirm = () => within(dialog()).getByRole('button', { name: 'Confirm booking' });
const tickets = () => within(dialog()).getByLabelText('Tickets');

describe('Booking: errors from the server', () => {
  it('INSUFFICIENT_SEATS: explains, reloads and applies the new seat count in the dialog', async () => {
    const { alert, api, user } = await bookAndFail(
      insufficientSeats,
      [{ ...rockNight, seatsAvailable: 2 }],
      3,
    );

    expect(alert).toHaveTextContent('Not enough seats available for this booking');
    await waitFor(() => {
      expect(within(dialog()).getByText('2 seats left')).toBeInTheDocument();
    });
    expect(api.events.search).toHaveBeenCalledTimes(2);
    expect(tickets()).toHaveAccessibleDescription('Only 2 seats left');
    expect(confirm()).toBeDisabled();

    await user.clear(tickets());
    await user.type(tickets(), '2');
    expect(confirm()).toBeEnabled();
  });

  it.each([
    ['EVENT_ALREADY_STARTED', alreadyStarted, 'This event has already started'],
    ['NOT_FOUND', notFound, 'Event not found'],
  ])('%s: explains, reloads and stops further booking', async (_code, error, message) => {
    const { alert, api } = await bookAndFail(error, []);

    expect(alert).toHaveTextContent(message);
    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });
    expect(confirm()).toBeDisabled();
    expect(tickets()).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: 'Add a ticket' })).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });

  it('INVALID_TICKETS: explains, reloads and lets the user try again', async () => {
    const { alert, api } = await bookAndFail(invalidTickets);

    expect(alert).toHaveTextContent('Tickets must be a whole number from 1 to 2147483647');
    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });
    expect(confirm()).toBeEnabled();
  });

  it('a network error can be retried; the alert goes away when confirming again', async () => {
    const { alert, api, user } = await bookAndFail(networkError);
    expect(alert).toHaveTextContent(NETWORK_ERROR_MESSAGE);
    const second = deferred<Booking>();
    api.bookings.book.mockReturnValueOnce(second.promise);

    await user.click(confirm());

    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
    expect(api.bookings.book).toHaveBeenCalledTimes(2);
  });

  it('shows no toast and keeps the dialog open after an error', async () => {
    await bookAndFail(insufficientSeats);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent('');
  });

  it('shows a generic message for an unexpected failure', async () => {
    const { alert } = await bookAndFail(new TypeError('x at BookTicketsDialog.tsx:9'));

    expect(alert).toHaveTextContent('Something went wrong. Please try again.');
    expect(alert).not.toHaveTextContent('BookTicketsDialog.tsx');
  });
});
