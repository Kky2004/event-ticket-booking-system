import { act, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyBooking } from '../../src/api/types';
import { NOW_REFRESH_MS } from '../../src/hooks/useNow';
import { MyBookingsPage } from '../../src/pages/MyBookingsPage';
import { makeMyBooking } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

/** The default booking's event starts 2026-12-20T14:00Z. */
const START = '2026-12-20T14:00:00.000Z';

function booking(overrides: Partial<MyBooking> = {}): MyBooking {
  const base = makeMyBooking();
  return { ...base, ...overrides, event: { ...base.event, dateTime: START, name: 'Rock Night' } };
}

async function renderCard(item: MyBooking) {
  const api = createFakeApi();
  api.bookings.listMine.mockResolvedValue([item]);
  renderWithProviders(
    <Routes>
      <Route path="/bookings" element={<MyBookingsPage />} />
    </Routes>,
    { route: '/bookings', api, session: makeSession() },
  );
  return screen.findByRole('article', { name: 'Rock Night' });
}

const cancelButton = (card: HTMLElement) =>
  within(card).queryByRole('button', { name: 'Cancel booking' });

describe('MyBookingsPage: when Cancel is offered', () => {
  beforeEach(() => {
    // Only the clock and intervals are faked, so findBy keeps working.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
  });

  it('offers Cancel for a confirmed booking of an event that has not started', async () => {
    const card = await renderCard(booking());

    const button = cancelButton(card);
    expect(button).toBeEnabled();
    expect(button).toHaveAccessibleDescription('Rock Night');
  });

  it('shows "Cancelled on <date>" instead for a cancelled booking', async () => {
    const card = await renderCard(
      booking({ status: 'CANCELLED', cancelledAt: '2026-12-11T10:00:00.000Z' }),
    );

    expect(cancelButton(card)).not.toBeInTheDocument();
    expect(
      within(card).getByText(/^Cancelled on Fri, 11 Dec,? 2026, 3:30\spm$/),
    ).toBeInTheDocument();
  });

  it('shows "Event started" instead once the event has started', async () => {
    vi.setSystemTime(new Date(START));
    const card = await renderCard(booking());

    expect(cancelButton(card)).not.toBeInTheDocument();
    expect(within(card).getByText('Event started')).toBeInTheDocument();
  });

  it('still offers Cancel one second before the start', async () => {
    vi.setSystemTime(new Date(Date.parse(START) - 1000));
    const card = await renderCard(booking());

    expect(cancelButton(card)).toBeInTheDocument();
  });

  it('says only "Cancelled on ..." for a cancelled booking whose event has started', async () => {
    vi.setSystemTime(new Date('2026-12-21T00:00:00.000Z'));
    const card = await renderCard(
      booking({ status: 'CANCELLED', cancelledAt: '2026-12-11T10:00:00.000Z' }),
    );

    expect(within(card).getByText(/^Cancelled on /)).toBeInTheDocument();
    expect(within(card).queryByText('Event started')).not.toBeInTheDocument();
  });

  it('removes Cancel when the start passes, without a reload', async () => {
    vi.setSystemTime(new Date(Date.parse(START) - 15_000));
    const card = await renderCard(booking());
    expect(cancelButton(card)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(NOW_REFRESH_MS);
    });

    expect(cancelButton(card)).not.toBeInTheDocument();
    expect(within(card).getByText('Event started')).toBeInTheDocument();
  });
});
