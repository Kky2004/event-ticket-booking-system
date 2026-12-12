import { act, screen, waitFor, within } from '@testing-library/react';
import { Link, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { Event } from '../../src/api/types';
import { EventsPage } from '../../src/pages/EventsPage';
import { deferred } from '../helpers/deferred';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

const rockNight = makeEvent({ id: 'e1', name: 'Rock Night' });
const jazzEvening = makeEvent({ id: 'e2', name: 'Jazz Evening', category: 'CONCERT' });
const techSummit = makeEvent({ id: 'e3', name: 'Tech Summit', category: 'CONFERENCE' });

function renderPage(route = '/events', api: FakeApi = createFakeApi()) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/events" element={<EventsPage />} />
      </Routes>
      <Link to="/events?name=jazz">Test: search jazz</Link>
    </>,
    { route, api, session: makeSession() },
  );
}

function withSearch(reply: Event[] | Promise<Event[]>): FakeApi {
  const api = createFakeApi();
  if (Array.isArray(reply)) {
    api.events.search.mockResolvedValue(reply);
  } else {
    api.events.search.mockReturnValue(reply);
  }
  return api;
}

const eventList = () => screen.getByRole('list', { name: 'Events' });
const cardNames = () =>
  within(eventList())
    .getAllByRole('article')
    .map((card) => within(card).getByRole('heading').textContent);

describe('EventsPage', () => {
  it('has the page heading', () => {
    renderPage('/events', withSearch([]));

    expect(screen.getByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
  });

  describe('loading', () => {
    it('asks for upcoming events with no filters when the URL has none', async () => {
      const api = withSearch([rockNight]);
      renderPage('/events', api);

      await screen.findByRole('list', { name: 'Events' });
      expect(api.events.search).toHaveBeenCalledTimes(1);
      expect(api.events.search).toHaveBeenCalledWith({});
    });

    it('sends the filters from the URL (dates as local day boundaries)', async () => {
      const api = withSearch([]);
      renderPage(
        '/events?name=%20rock%20&category=CONCERT&from=2026-12-20&to=2026-12-21&minPrice=100&maxPrice=999.5&page=2',
        api,
      );

      await waitFor(() => {
        expect(api.events.search).toHaveBeenCalledWith({
          name: 'rock',
          category: 'CONCERT',
          from: '2026-12-19T18:30:00.000Z',
          to: '2026-12-21T18:29:59.999Z',
          minPrice: '100',
          maxPrice: '999.5',
        });
      });
    });

    it('shows an accessible loading status while the request runs', async () => {
      const request = deferred<Event[]>();
      renderPage('/events', withSearch(request.promise));

      expect(screen.getByRole('status')).toHaveTextContent('Loading events');

      await act(async () => {
        request.resolve([rockNight]);
        await request.promise;
      });
      expect(screen.queryByText('Loading events')).not.toBeInTheDocument();
    });
  });

  describe('results', () => {
    it('shows one card per event, in the order the API returns them', async () => {
      renderPage('/events', withSearch([rockNight, jazzEvening, techSummit]));

      await screen.findByRole('list', { name: 'Events' });
      expect(cardNames()).toEqual(['Rock Night', 'Jazz Evening', 'Tech Summit']);
      expect(within(eventList()).getAllByRole('listitem')).toHaveLength(3);
    });

    it('lays the cards out in 1 column on phones, 2 on small and 3 on large screens', async () => {
      renderPage('/events', withSearch([rockNight]));

      expect(await screen.findByRole('list', { name: 'Events' })).toHaveClass(
        'grid',
        'grid-cols-1',
        'sm:grid-cols-2',
        'lg:grid-cols-3',
      );
    });

    it('says how many events were found', async () => {
      renderPage('/events', withSearch([rockNight, jazzEvening]));

      expect(await screen.findByText('2 events')).toBeInTheDocument();
    });

    it('says "1 event" for a single result', async () => {
      renderPage('/events', withSearch([rockNight]));

      expect(await screen.findByText('1 event')).toBeInTheDocument();
    });
  });

  describe('empty', () => {
    it('says there are no upcoming events when no filters are set', async () => {
      renderPage('/events', withSearch([]));

      expect(await screen.findByText('No upcoming events')).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Events' })).not.toBeInTheDocument();
    });

    it('says nothing matches when filters are set', async () => {
      renderPage('/events?venue=Arena', withSearch([]));

      expect(await screen.findByText('No events match your filters')).toBeInTheDocument();
      expect(screen.queryByText('No upcoming events')).not.toBeInTheDocument();
    });
  });

  describe('errors', () => {
    it('shows the error with a Retry button, which loads again', async () => {
      const api = createFakeApi();
      api.events.search
        .mockRejectedValueOnce(
          new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
        )
        .mockResolvedValueOnce([rockNight]);
      const { user } = renderPage('/events', api);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(NETWORK_ERROR_MESSAGE);

      await user.click(within(alert).getByRole('button', { name: 'Retry' }));

      expect(await screen.findByRole('list', { name: 'Events' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });

    it('shows a generic message for an unexpected failure', async () => {
      const api = createFakeApi();
      api.events.search.mockRejectedValue(new TypeError('cannot read x at EventsPage.tsx:12'));
      renderPage('/events', api);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Something went wrong. Please try again.');
      expect(alert).not.toHaveTextContent('EventsPage.tsx');
    });
  });

  describe('responses that arrive late', () => {
    it('ignores an older result that arrives after the newer one', async () => {
      const first = deferred<Event[]>();
      const second = deferred<Event[]>();
      const api = createFakeApi();
      api.events.search.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const { user } = renderPage('/events', api);

      await user.click(screen.getByRole('link', { name: 'Test: search jazz' }));
      await act(async () => {
        second.resolve([jazzEvening]);
        await second.promise;
      });
      await act(async () => {
        first.resolve([rockNight]);
        await first.promise;
      });

      expect(cardNames()).toEqual(['Jazz Evening']);
      expect(api.events.search).toHaveBeenLastCalledWith({ name: 'jazz' });
    });

    it('keeps loading when the older result arrives first', async () => {
      const first = deferred<Event[]>();
      const second = deferred<Event[]>();
      const api = createFakeApi();
      api.events.search.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const { user } = renderPage('/events', api);

      await user.click(screen.getByRole('link', { name: 'Test: search jazz' }));
      await act(async () => {
        first.resolve([rockNight]);
        await first.promise;
      });

      expect(screen.getByRole('status')).toHaveTextContent('Loading events');
      expect(screen.queryByRole('heading', { name: 'Rock Night' })).not.toBeInTheDocument();
    });

    it('ignores an older failure that arrives after the newer result', async () => {
      const first = deferred<Event[]>();
      const api = createFakeApi();
      api.events.search.mockReturnValueOnce(first.promise).mockResolvedValueOnce([jazzEvening]);
      const { user } = renderPage('/events', api);

      await user.click(screen.getByRole('link', { name: 'Test: search jazz' }));
      await screen.findByRole('heading', { name: 'Jazz Evening' });
      await act(async () => {
        first.reject(
          new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
        );
        await first.promise.catch(() => undefined);
      });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(cardNames()).toEqual(['Jazz Evening']);
    });

    it('does nothing when a result arrives after the page is gone', async () => {
      const request = deferred<Event[]>();
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { unmount } = renderPage('/events', withSearch(request.promise));

      unmount();
      await act(async () => {
        request.resolve([rockNight]);
        await request.promise;
      });

      expect(consoleError).not.toHaveBeenCalled();
    });
  });
});
