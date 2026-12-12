import { act, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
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
const summit = makeEvent({
  id: 'e2',
  eventCode: 'TECH-1',
  name: 'Tech Summit',
  category: 'CONFERENCE',
});

function renderAdminPage(api: FakeApi) {
  return renderWithProviders(
    <Routes>
      <Route path="/admin/events" element={<AdminEventsPage />} />
    </Routes>,
    { route: '/admin/events', api, session: makeSession(makeUser({ role: 'ADMIN' })) },
  );
}

function apiListing(reply: Event[] | Promise<Event[]>): FakeApi {
  const api = createFakeApi();
  if (Array.isArray(reply)) {
    api.events.search.mockResolvedValue(reply);
  } else {
    api.events.search.mockReturnValue(reply);
  }
  return api;
}

const table = () => screen.getByRole('table', { name: 'Events' });
const cardList = () => screen.getByRole('list', { name: 'Events' });

describe('AdminEventsPage', () => {
  it('has the heading, a New event button and the started-events note', () => {
    renderAdminPage(apiListing([]));

    expect(screen.getByRole('heading', { level: 1, name: 'Manage events' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New event' })).toBeEnabled();
    expect(
      screen.getByText(
        "Only upcoming events are listed. Events that have started can't be edited, deleted or given more seats here.",
      ),
    ).toBeInTheDocument();
  });

  it('loads the upcoming events with no filters, showing a loading status meanwhile', async () => {
    const request = deferred<Event[]>();
    const api = apiListing(request.promise);
    renderAdminPage(api);

    expect(screen.getByRole('status')).toHaveTextContent('Loading events');
    await act(async () => {
      request.resolve([rockNight]);
      await request.promise;
    });

    expect(api.events.search).toHaveBeenCalledTimes(1);
    expect(api.events.search).toHaveBeenCalledWith({});
    expect(screen.queryByText('Loading events')).not.toBeInTheDocument();
  });

  describe('table (desktop)', () => {
    it('has a header and one row per event, in API order', async () => {
      renderAdminPage(apiListing([rockNight, summit]));

      await screen.findByRole('table', { name: 'Events' });
      const headers = within(table())
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent);
      expect(headers).toEqual(['Code', 'Event', 'Date', 'Price', 'Seats', 'Actions']);
      const rows = within(table()).getAllByRole('row').slice(1);
      expect(rows.map((row) => within(row).getAllByRole('cell')[1]?.textContent)).toEqual([
        'Rock NightCity Arena · Concert',
        'Tech SummitCity Arena · Conference',
      ]);
    });

    it('shows code, name, venue, category, local date, price and seats', async () => {
      renderAdminPage(apiListing([rockNight]));

      const row = (await screen.findAllByRole('row'))[1];
      if (row === undefined) throw new Error('no row');
      expect(within(row).getByText('ROCK-2026')).toBeInTheDocument();
      expect(within(row).getByText('Rock Night')).toBeInTheDocument();
      expect(within(row).getByText('City Arena · Concert')).toBeInTheDocument();
      expect(within(row).getByText(/^Sun, 20 Dec,? 2026, 7:30\spm$/).tagName).toBe('TIME');
      expect(within(row).getByText('₹1,234.50')).toHaveClass('tabular');
      expect(within(row).getByText('42')).toHaveClass('tabular');
    });

    it('offers Edit, Add seats and Delete on every row, described by the event name', async () => {
      renderAdminPage(apiListing([rockNight]));

      const row = (await screen.findAllByRole('row'))[1];
      if (row === undefined) throw new Error('no row');
      for (const name of ['Edit', 'Add seats', 'Delete']) {
        const button = within(row).getByRole('button', { name });
        expect(button).toBeEnabled();
        expect(button).toHaveAccessibleDescription('Rock Night');
      }
    });

    it('is shown from md up, while a card list is shown on phones', async () => {
      renderAdminPage(apiListing([rockNight]));

      expect(await screen.findByRole('table', { name: 'Events' })).toHaveClass(
        'hidden',
        'md:table',
      );
      expect(cardList()).toHaveClass('md:hidden');
    });
  });

  describe('cards (phones)', () => {
    it('shows one card per event with the same details and actions', async () => {
      renderAdminPage(apiListing([rockNight, summit]));

      await screen.findByRole('list', { name: 'Events' });
      const card = within(cardList()).getByRole('article', { name: 'Rock Night' });
      expect(within(card).getByText('ROCK-2026')).toBeInTheDocument();
      expect(within(card).getByText('City Arena · Concert')).toBeInTheDocument();
      expect(within(card).getByText('₹1,234.50')).toBeInTheDocument();
      expect(within(card).getByText('42 seats')).toBeInTheDocument();
      for (const name of ['Edit', 'Add seats', 'Delete']) {
        expect(within(card).getByRole('button', { name })).toBeEnabled();
      }
      expect(within(cardList()).getAllByRole('article')).toHaveLength(2);
    });
  });

  it('renders names and venues from the API as plain text', async () => {
    const name = '<img src=x onerror="alert(1)">';
    renderAdminPage(apiListing([{ ...rockNight, name, venue: '<b>Hall</b>' }]));

    await screen.findByRole('table', { name: 'Events' });
    expect(within(table()).getByText(name)).toBeInTheDocument();
    expect(document.querySelector('main img, table img, table b, article b')).toBeNull();
  });

  it('shows the empty state when there are no upcoming events', async () => {
    renderAdminPage(apiListing([]));

    expect(await screen.findByText('No upcoming events')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the error with Retry, which loads again', async () => {
    const api = createFakeApi();
    api.events.search
      .mockRejectedValueOnce(
        new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
      )
      .mockResolvedValueOnce([rockNight]);
    const { user } = renderAdminPage(api);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(NETWORK_ERROR_MESSAGE);
    await user.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('table', { name: 'Events' })).toBeInTheDocument();
    expect(api.events.search).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the answer arrives after the page is gone', async () => {
    const request = deferred<Event[]>();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { unmount } = renderAdminPage(apiListing(request.promise));

    unmount();
    await act(async () => {
      request.resolve([rockNight]);
      await request.promise;
    });

    expect(consoleError).not.toHaveBeenCalled();
  });
});
