import { act, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { Booking, MyBooking } from '../../src/api/types';
import { MyBookingsPage } from '../../src/pages/MyBookingsPage';
import { deferred } from '../helpers/deferred';
import { makeMyBooking } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

const rockNight: MyBooking = {
  ...makeMyBooking(),
  id: 'b1',
  tickets: 2,
  totalPrice: 998,
  event: { ...makeMyBooking().event, name: 'Rock Night', dateTime: '2026-12-20T14:00:00.000Z' },
};

const CANCELLED_AT = '2026-12-12T10:00:00.000Z';

function cancelledBooking(): Booking {
  return {
    id: 'b1',
    userId: 'u1',
    eventId: rockNight.eventId,
    tickets: 2,
    totalPrice: 998,
    status: 'CANCELLED',
    bookedAt: rockNight.bookedAt,
    cancelledAt: CANCELLED_AT,
  };
}

async function openCancel(api: FakeApi) {
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/bookings" element={<MyBookingsPage />} />
    </Routes>,
    { route: '/bookings', api, session: makeSession() },
  );
  const card = await screen.findByRole('article', { name: 'Rock Night' });
  const cancelButton = within(card).getByRole('button', { name: 'Cancel booking' });
  await rendered.user.click(cancelButton);
  return { ...rendered, card, cancelButton };
}

function apiListing(...replies: MyBooking[][]): FakeApi {
  const api = createFakeApi();
  for (const reply of replies) {
    api.bookings.listMine.mockResolvedValueOnce(reply);
  }
  return api;
}

const dialog = () => screen.getByRole('dialog', { name: 'Cancel booking' });
const yesCancel = () => within(dialog()).getByRole('button', { name: 'Yes, cancel' });
const keep = () => within(dialog()).getByRole('button', { name: 'Keep booking' });
const notifications = () => screen.getByRole('region', { name: 'Notifications' });

describe('MyBookingsPage: cancelling', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date(CANCELLED_AT));
  });

  describe('the confirm dialog', () => {
    it('names the event, the tickets and the total, and focuses "Keep booking"', async () => {
      await openCancel(apiListing([rockNight]));

      expect(dialog()).toHaveAttribute('aria-modal', 'true');
      expect(dialog()).toHaveTextContent(
        'Cancel 2 tickets for Rock Night (₹998.00)? The seats go back on sale.',
      );
      expect(keep()).toHaveFocus();
    });

    it('says "1 ticket" for a single ticket', async () => {
      await openCancel(apiListing([{ ...rockNight, tickets: 1, totalPrice: 499 }]));

      expect(dialog()).toHaveTextContent('Cancel 1 ticket for Rock Night (₹499.00)?');
    });

    it.each([
      [
        'Keep booking',
        async (u: ReturnType<typeof renderWithProviders>['user']) => u.click(keep()),
      ],
      [
        'Escape',
        async (u: ReturnType<typeof renderWithProviders>['user']) => u.keyboard('{Escape}'),
      ],
    ])('closes with %s without cancelling, focus back on Cancel', async (_how, close) => {
      const api = apiListing([rockNight]);
      const { user, cancelButton } = await openCancel(api);

      await close(user);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(cancelButton).toHaveFocus();
      expect(api.bookings.cancel).not.toHaveBeenCalled();
    });
  });

  describe('confirming', () => {
    it('cancels the booking, closes the dialog, marks the row and shows a toast', async () => {
      const reload = deferred<MyBooking[]>();
      const api = apiListing([rockNight]);
      api.bookings.listMine.mockReturnValueOnce(reload.promise);
      api.bookings.cancel.mockResolvedValue(cancelledBooking());
      const { user, card } = await openCancel(api);

      await user.click(yesCancel());

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(api.bookings.cancel).toHaveBeenCalledTimes(1);
      expect(api.bookings.cancel).toHaveBeenCalledWith('b1');
      expect(within(card).getByText('Cancelled')).toBeInTheDocument();
      expect(within(card).getByText(/^Cancelled on /)).toBeInTheDocument();
      expect(
        within(card).queryByRole('button', { name: 'Cancel booking' }),
      ).not.toBeInTheDocument();
      expect(notifications()).toHaveTextContent('Cancelled 2 tickets for Rock Night.');
      expect(api.bookings.listMine).toHaveBeenCalledTimes(2);
      expect(screen.queryByText('Loading bookings')).not.toBeInTheDocument();

      await act(async () => {
        reload.resolve([{ ...rockNight, status: 'CANCELLED', cancelledAt: CANCELLED_AT }]);
        await reload.promise;
      });
      expect(screen.getByRole('article', { name: 'Rock Night' })).toHaveTextContent('Cancelled');
    });

    it("moves focus to the cancelled booking's title, which keeps it after the reload", async () => {
      const reload = deferred<MyBooking[]>();
      const api = apiListing([rockNight]);
      api.bookings.listMine.mockReturnValueOnce(reload.promise);
      api.bookings.cancel.mockResolvedValue(cancelledBooking());
      const { user, card } = await openCancel(api);

      await user.click(yesCancel());

      const title = within(card).getByRole('heading', { level: 2, name: 'Rock Night' });
      await waitFor(() => {
        expect(title).toHaveFocus();
      });
      expect(title).toHaveAttribute('tabindex', '-1');
      await act(async () => {
        reload.resolve([{ ...rockNight, status: 'CANCELLED', cancelledAt: CANCELLED_AT }]);
        await reload.promise;
      });
      expect(
        within(screen.getByRole('article', { name: 'Rock Night' })).getByRole('heading', {
          level: 2,
        }),
      ).toHaveFocus();
    });

    it('disables "Yes, cancel" while cancelling, so a second click sends nothing', async () => {
      const request = deferred<Booking>();
      const api = apiListing([rockNight], [rockNight]);
      api.bookings.cancel.mockReturnValue(request.promise);
      const { user } = await openCancel(api);

      await user.click(yesCancel());

      const pending = within(dialog()).getByRole('button', { name: /cancelling…/i });
      expect(pending).toBeDisabled();
      await user.click(pending);
      expect(api.bookings.cancel).toHaveBeenCalledTimes(1);

      await act(async () => {
        request.resolve(cancelledBooking());
        await request.promise;
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('errors from the server', () => {
    it.each([
      ['BOOKING_ALREADY_CANCELLED', 409, 'This booking is already cancelled'],
      ['EVENT_ALREADY_STARTED', 400, 'This event has already started'],
      ['NOT_BOOKING_OWNER', 403, 'You can only cancel your own bookings'],
      ['NOT_FOUND', 404, 'Booking not found'],
    ])('%s: shown in the dialog, list reloaded, no retry', async (code, status, message) => {
      const api = apiListing([rockNight], [rockNight]);
      api.bookings.cancel.mockRejectedValue(new ApiError({ status, code, message }));
      const { user } = await openCancel(api);

      await user.click(yesCancel());

      expect(await within(dialog()).findByRole('alert')).toHaveTextContent(message);
      expect(yesCancel()).toBeDisabled();
      expect(keep()).toBeEnabled();
      await waitFor(() => {
        expect(api.bookings.listMine).toHaveBeenCalledTimes(2);
      });
      expect(notifications()).toHaveTextContent('');
    });

    it('a network error can be retried; the alert goes away when trying again', async () => {
      const api = apiListing([rockNight], [rockNight], [rockNight]);
      api.bookings.cancel
        .mockRejectedValueOnce(
          new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
        )
        .mockResolvedValueOnce(cancelledBooking());
      const { user } = await openCancel(api);

      await user.click(yesCancel());
      expect(await within(dialog()).findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
      expect(yesCancel()).toBeEnabled();

      await user.click(yesCancel());

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(api.bookings.cancel).toHaveBeenCalledTimes(2);
    });

    it('shows a generic message for an unexpected failure', async () => {
      const api = apiListing([rockNight], [rockNight]);
      api.bookings.cancel.mockRejectedValue(new TypeError('oops at CancelBookingDialog.tsx:1'));
      const { user } = await openCancel(api);

      await user.click(yesCancel());

      const alert = await within(dialog()).findByRole('alert');
      expect(alert).toHaveTextContent('Something went wrong. Please try again.');
      expect(alert).not.toHaveTextContent('CancelBookingDialog.tsx');
    });
  });
});
