import { act, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { MyBooking } from '../../src/api/types';
import { MyBookingsPage } from '../../src/pages/MyBookingsPage';
import { deferred } from '../helpers/deferred';
import { makeMyBooking } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  renderWithProviders,
} from '../helpers/renderWithProviders';

function renderPage(api: FakeApi) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/bookings" element={<MyBookingsPage />} />
        <Route path="/events" element={<h1>Events page</h1>} />
      </Routes>
      <LocationDisplay />
    </>,
    { route: '/bookings', api, session: makeSession() },
  );
}

function apiListing(reply: MyBooking[] | Promise<MyBooking[]>): FakeApi {
  const api = createFakeApi();
  if (Array.isArray(reply)) {
    api.bookings.listMine.mockResolvedValue(reply);
  } else {
    api.bookings.listMine.mockReturnValue(reply);
  }
  return api;
}

function booking(id: string, name: string, overrides: Partial<MyBooking> = {}): MyBooking {
  const base = makeMyBooking();
  return { ...base, id, ...overrides, event: { ...base.event, ...overrides.event, name } };
}

const bookingList = () => screen.getByRole('list', { name: 'Bookings' });

describe('MyBookingsPage', () => {
  it('has the page heading', () => {
    renderPage(apiListing([]));

    expect(screen.getByRole('heading', { level: 1, name: 'My bookings' })).toBeInTheDocument();
  });

  it('loads the bookings once, showing an accessible loading status meanwhile', async () => {
    const request = deferred<MyBooking[]>();
    const api = apiListing(request.promise);
    renderPage(api);

    expect(screen.getByRole('status')).toHaveTextContent('Loading bookings');

    await act(async () => {
      request.resolve([booking('b1', 'Rock Night')]);
      await request.promise;
    });
    expect(screen.queryByText('Loading bookings')).not.toBeInTheDocument();
    expect(api.bookings.listMine).toHaveBeenCalledTimes(1);
  });

  describe('booking cards', () => {
    it('shows one card per booking, in the order the API returns them', async () => {
      renderPage(
        apiListing([
          booking('b1', 'Rock Night'),
          booking('b2', 'Jazz Evening'),
          booking('b3', 'Tech Summit'),
        ]),
      );

      await screen.findByRole('list', { name: 'Bookings' });
      expect(
        within(bookingList())
          .getAllByRole('article')
          .map((card) => within(card).getByRole('heading').textContent),
      ).toEqual(['Rock Night', 'Jazz Evening', 'Tech Summit']);
    });

    it('shows the event, venue, local start, tickets, total, booking time and status', async () => {
      renderPage(
        apiListing([
          booking('b1', 'Rock Night', {
            tickets: 2,
            totalPrice: 998,
            bookedAt: '2026-12-10T10:00:00.000Z',
            event: {
              ...makeMyBooking().event,
              venue: 'City Arena',
              dateTime: '2026-12-20T14:00:00.000Z',
            },
          }),
        ]),
      );

      const card = await screen.findByRole('article', { name: 'Rock Night' });
      expect(within(card).getByText('City Arena')).toBeInTheDocument();
      const start = within(card).getByText(/^Sun, 20 Dec,? 2026, 7:30\spm$/);
      expect(start.tagName).toBe('TIME');
      expect(start).toHaveAttribute('datetime', '2026-12-20T14:00:00.000Z');
      expect(within(card).getByText('2 tickets')).toBeInTheDocument();
      expect(within(card).getByText('₹998.00')).toHaveClass('tabular');
      expect(within(card).getByText(/^Booked Thu, 10 Dec,? 2026, 3:30\spm$/)).toBeInTheDocument();
      expect(within(card).getByText('Confirmed')).toBeInTheDocument();
    });

    it('says "1 ticket" for a single ticket', async () => {
      renderPage(apiListing([booking('b1', 'Rock Night', { tickets: 1, totalPrice: 499 })]));

      const card = await screen.findByRole('article', { name: 'Rock Night' });
      expect(within(card).getByText('1 ticket')).toBeInTheDocument();
    });

    it('shows a Cancelled badge for a cancelled booking', async () => {
      renderPage(
        apiListing([
          booking('b1', 'Rock Night', {
            status: 'CANCELLED',
            cancelledAt: '2026-12-11T10:00:00.000Z',
          }),
        ]),
      );

      const card = await screen.findByRole('article', { name: 'Rock Night' });
      expect(within(card).getByText('Cancelled')).toBeInTheDocument();
      expect(within(card).queryByText('Confirmed')).not.toBeInTheDocument();
    });

    it('renders names and venues from the API as plain text', async () => {
      const name = '<img src=x onerror="alert(1)">';
      renderPage(
        apiListing([
          booking('b1', name, { event: { ...makeMyBooking().event, venue: '<b>Arena</b>' } }),
        ]),
      );

      const card = await screen.findByRole('article', { name });
      expect(within(card).getByText('<b>Arena</b>')).toBeInTheDocument();
      expect(card.querySelector('img, b')).toBeNull();
    });
  });

  describe('empty', () => {
    it('says there are no bookings and links to the events', async () => {
      const { user } = renderPage(apiListing([]));

      expect(await screen.findByText('You have no bookings yet')).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Bookings' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('link', { name: 'Browse events' }));
      expect(currentLocation()).toBe('/events');
    });
  });

  describe('errors', () => {
    it('shows the error with Retry, which loads again', async () => {
      const api = createFakeApi();
      api.bookings.listMine
        .mockRejectedValueOnce(
          new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
        )
        .mockResolvedValueOnce([booking('b1', 'Rock Night')]);
      const { user } = renderPage(api);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(NETWORK_ERROR_MESSAGE);
      await user.click(within(alert).getByRole('button', { name: 'Retry' }));

      expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(api.bookings.listMine).toHaveBeenCalledTimes(2);
    });

    it('shows a generic message for an unexpected failure', async () => {
      const api = createFakeApi();
      api.bookings.listMine.mockRejectedValue(new TypeError('boom at MyBookingsPage.tsx:3'));
      renderPage(api);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Something went wrong. Please try again.');
      expect(alert).not.toHaveTextContent('MyBookingsPage.tsx');
    });
  });

  describe('responses that arrive late', () => {
    it('does nothing when the answer arrives after the page is gone', async () => {
      const request = deferred<MyBooking[]>();
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { unmount } = renderPage(apiListing(request.promise));

      unmount();
      await act(async () => {
        request.resolve([booking('b1', 'Rock Night')]);
        await request.promise;
      });

      expect(consoleError).not.toHaveBeenCalled();
    });
  });
});
