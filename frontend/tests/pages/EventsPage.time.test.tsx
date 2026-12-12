import { act, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NOW_REFRESH_MS } from '../../src/hooks/useNow';
import { EventsPage } from '../../src/pages/EventsPage';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

describe('EventsPage over time', () => {
  it('flips a card to "Event started" when its start passes, without a reload', async () => {
    // Only intervals and the clock are faked, so Testing Library's findBy still works.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-20T13:59:45.000Z'));
    const api = createFakeApi();
    api.events.search.mockResolvedValue([
      makeEvent({ id: 'e1', name: 'Rock Night', dateTime: '2026-12-20T14:00:00.000Z' }),
      makeEvent({ id: 'e2', name: 'Late Show', dateTime: '2026-12-20T18:00:00.000Z' }),
    ]);
    renderWithProviders(
      <Routes>
        <Route path="/events" element={<EventsPage />} />
      </Routes>,
      { route: '/events', api, session: makeSession() },
    );
    const rockNight = await screen.findByRole('article', { name: 'Rock Night' });
    expect(within(rockNight).getByRole('button', { name: 'Book' })).toBeEnabled();

    act(() => {
      vi.advanceTimersByTime(NOW_REFRESH_MS);
    });

    expect(within(rockNight).getByRole('button', { name: 'Event started' })).toBeDisabled();
    const lateShow = screen.getByRole('article', { name: 'Late Show' });
    expect(within(lateShow).getByRole('button', { name: 'Book' })).toBeEnabled();
    expect(api.events.search).toHaveBeenCalledTimes(1);
  });
});
