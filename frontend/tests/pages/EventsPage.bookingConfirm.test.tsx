import { act, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Booking, Event } from '../../src/api/types';
import { TOAST_DURATION_MS } from '../../src/components/ui/Toast';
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

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'b1',
    userId: 'u1',
    eventId: 'e1',
    tickets: 2,
    totalPrice: 998,
    status: 'CONFIRMED',
    bookedAt: '2026-12-12T10:00:00.000Z',
    cancelledAt: null,
    ...overrides,
  };
}

function apiWith(...searchReplies: Event[][]): FakeApi {
  const api = createFakeApi();
  for (const reply of searchReplies) {
    api.events.search.mockResolvedValueOnce(reply);
  }
  return api;
}

async function openDialog(api: FakeApi) {
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/events" element={<EventsPage />} />
    </Routes>,
    { route: '/events', api, session: makeSession() },
  );
  const card = await screen.findByRole('article', { name: 'Rock Night' });
  const bookButton = within(card).getByRole('button', { name: 'Book' });
  await rendered.user.click(bookButton);
  return { ...rendered, bookButton };
}

const dialog = () => screen.getByRole('dialog', { name: 'Book tickets' });
const notifications = () => screen.getByRole('region', { name: 'Notifications' });

describe('Booking: confirm', () => {
  it('books the chosen number of tickets for the event', async () => {
    const api = apiWith([rockNight], [rockNight]);
    api.bookings.book.mockResolvedValue(makeBooking());
    const { user } = await openDialog(api);

    await user.click(within(dialog()).getByRole('button', { name: 'Add a ticket' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Confirm booking' }));

    expect(api.bookings.book).toHaveBeenCalledTimes(1);
    expect(api.bookings.book).toHaveBeenCalledWith('e1', 2);
  });

  it('on success closes the dialog, shows a toast and returns focus to Book', async () => {
    const api = apiWith([rockNight], [rockNight]);
    api.bookings.book.mockResolvedValue(makeBooking({ tickets: 2, totalPrice: 998 }));
    const { user, bookButton } = await openDialog(api);

    await user.click(within(dialog()).getByRole('button', { name: 'Add a ticket' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Confirm booking' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(notifications()).toHaveAttribute('aria-live', 'polite');
    expect(notifications()).toHaveTextContent('Booked 2 tickets for Rock Night. Total ₹998.00.');
    expect(bookButton).toHaveFocus();
  });

  it('says "1 ticket" for a single ticket', async () => {
    const api = apiWith([rockNight], [rockNight]);
    api.bookings.book.mockResolvedValue(makeBooking({ tickets: 1, totalPrice: 499 }));
    const { user } = await openDialog(api);

    await user.click(within(dialog()).getByRole('button', { name: 'Confirm booking' }));

    expect(
      await within(notifications()).findByText(/Booked 1 ticket for Rock Night/),
    ).toBeVisible();
  });

  it('reloads the events and shows the new seat count, keeping the list on screen', async () => {
    const reload = deferred<Event[]>();
    const api = apiWith([rockNight]);
    api.events.search.mockReturnValueOnce(reload.promise);
    api.bookings.book.mockResolvedValue(makeBooking());
    const { user } = await openDialog(api);

    await user.click(within(dialog()).getByRole('button', { name: 'Add a ticket' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Confirm booking' }));

    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.queryByText('Loading events')).not.toBeInTheDocument();

    await act(async () => {
      reload.resolve([{ ...rockNight, seatsAvailable: 3 }]);
      await reload.promise;
    });
    const card = screen.getByRole('article', { name: 'Rock Night' });
    expect(within(card).getByText('Only 3 left')).toBeInTheDocument();
  });

  it('disables Confirm and the picker while booking, so a second click sends nothing', async () => {
    const booking = deferred<Booking>();
    const api = apiWith([rockNight], [rockNight]);
    api.bookings.book.mockReturnValue(booking.promise);
    const { user } = await openDialog(api);

    await user.click(within(dialog()).getByRole('button', { name: 'Confirm booking' }));

    const pending = within(dialog()).getByRole('button', { name: /booking…/i });
    expect(pending).toBeDisabled();
    expect(within(dialog()).getByLabelText('Tickets')).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: 'Add a ticket' })).toBeDisabled();
    await user.click(pending);
    expect(api.bookings.book).toHaveBeenCalledTimes(1);

    await act(async () => {
      booking.resolve(makeBooking());
      await booking.promise;
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('toast', () => {
    it('has an empty live region before anything happens', async () => {
      await openDialog(apiWith([rockNight]));

      expect(notifications()).toHaveTextContent('');
    });

    it('can be dismissed', async () => {
      const api = apiWith([rockNight], [rockNight]);
      api.bookings.book.mockResolvedValue(makeBooking());
      const { user } = await openDialog(api);
      await user.click(within(dialog()).getByRole('button', { name: 'Confirm booking' }));

      await user.click(
        await within(notifications()).findByRole('button', { name: 'Dismiss notification' }),
      );

      expect(notifications()).toHaveTextContent('');
    });

    it('hides itself after a few seconds', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const api = apiWith([rockNight], [rockNight]);
      api.bookings.book.mockResolvedValue(makeBooking());
      const { user } = await openDialog(api);
      await user.click(within(dialog()).getByRole('button', { name: 'Confirm booking' }));
      await within(notifications()).findByText(/Booked/);

      act(() => {
        vi.advanceTimersByTime(TOAST_DURATION_MS - 100);
      });
      expect(notifications()).toHaveTextContent(/Booked/);

      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(notifications()).toHaveTextContent('');
    });
  });
});
