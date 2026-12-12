import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Event } from '../../src/api/types';
import { EventsPage } from '../../src/pages/EventsPage';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

const rockNight = makeEvent({
  id: 'e1',
  name: 'Rock Night',
  venue: 'City Arena',
  ticketPrice: 499,
  seatsAvailable: 5,
  dateTime: '2099-12-20T14:00:00.000Z',
});
const jazz = makeEvent({ id: 'e2', name: 'Jazz Evening', dateTime: '2099-12-21T14:00:00.000Z' });

async function renderAndOpen(events: Event[] = [rockNight, jazz], name = 'Rock Night') {
  const api = createFakeApi();
  api.events.search.mockResolvedValue(events);
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/events" element={<EventsPage />} />
    </Routes>,
    { route: '/events', api, session: makeSession() },
  );
  const card = await screen.findByRole('article', { name });
  const bookButton = within(card).getByRole('button', { name: 'Book' });
  await rendered.user.click(bookButton);
  return { ...rendered, bookButton, dialog: screen.getByRole('dialog', { name: 'Book tickets' }) };
}

const tickets = () => screen.getByLabelText('Tickets');
const total = () => screen.getByRole('status', { name: 'Total' });
const confirm = () => screen.getByRole('button', { name: 'Confirm booking' });
const minus = () => screen.getByRole('button', { name: 'Remove a ticket' });
const plus = () => screen.getByRole('button', { name: 'Add a ticket' });

describe('Booking dialog', () => {
  describe('opening and closing (Modal)', () => {
    it('opens a modal dialog for the chosen event', async () => {
      const { dialog } = await renderAndOpen();

      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(within(dialog).getByRole('heading', { name: 'Book tickets' })).toBeInTheDocument();
      expect(within(dialog).getByText('Rock Night')).toBeInTheDocument();
      expect(within(dialog).getByText('City Arena')).toBeInTheDocument();
      expect(within(dialog).getByText('₹499.00 per ticket')).toBeInTheDocument();
      expect(within(dialog).getByText('5 seats left')).toBeInTheDocument();
    });

    it('opens for the event whose Book button was pressed', async () => {
      const { dialog } = await renderAndOpen([rockNight, jazz], 'Jazz Evening');

      expect(within(dialog).getByText('Jazz Evening')).toBeInTheDocument();
      expect(within(dialog).queryByText('Rock Night')).not.toBeInTheDocument();
    });

    it('moves focus to the ticket count', async () => {
      await renderAndOpen();

      expect(tickets()).toHaveFocus();
    });

    it('keeps focus inside: Tab from the last control goes to the first, Shift+Tab back', async () => {
      const { user, dialog } = await renderAndOpen();
      const close = within(dialog).getByRole('button', { name: 'Close' });

      confirm().focus();
      await user.tab();
      expect(close).toHaveFocus();

      await user.tab({ shift: true });
      expect(confirm()).toHaveFocus();
    });

    it('skips disabled controls when wrapping focus', async () => {
      const { user, dialog } = await renderAndOpen();
      await user.clear(tickets());
      await user.type(tickets(), '0');
      const close = within(dialog).getByRole('button', { name: 'Close' });

      close.focus();
      await user.tab({ shift: true });

      expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    });

    it.each([
      [
        'Escape',
        async (u: ReturnType<typeof renderWithProviders>['user']) => u.keyboard('{Escape}'),
      ],
      [
        'the Close button',
        async (u: ReturnType<typeof renderWithProviders>['user']) =>
          u.click(screen.getByRole('button', { name: 'Close' })),
      ],
      [
        'Cancel',
        async (u: ReturnType<typeof renderWithProviders>['user']) =>
          u.click(screen.getByRole('button', { name: 'Cancel' })),
      ],
      [
        'the backdrop',
        async (u: ReturnType<typeof renderWithProviders>['user']) =>
          u.click(screen.getByTestId('modal-backdrop')),
      ],
    ])('closes with %s and returns focus to the Book button', async (_how, close) => {
      const { user, bookButton } = await renderAndOpen();

      await close(user);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(bookButton).toHaveFocus();
    });

    it('does not close when clicking inside the dialog', async () => {
      const { user, dialog } = await renderAndOpen();

      await user.click(within(dialog).getByText('Rock Night'));

      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('locks page scroll while open and restores it after', async () => {
      document.body.style.overflow = 'auto';
      const { user } = await renderAndOpen();

      expect(document.body.style.overflow).toBe('hidden');

      await user.keyboard('{Escape}');
      expect(document.body.style.overflow).toBe('auto');
      document.body.style.overflow = '';
    });
  });

  describe('ticket count', () => {
    it('starts at 1 ticket with its total, and minus disabled', async () => {
      await renderAndOpen();

      expect(tickets()).toHaveValue('1');
      expect(tickets()).toHaveAttribute('inputmode', 'numeric');
      expect(total()).toHaveTextContent('₹499.00');
      expect(minus()).toBeDisabled();
      expect(confirm()).toBeEnabled();
    });

    it('plus and minus change the count and the total', async () => {
      const { user } = await renderAndOpen();

      await user.click(plus());
      await user.click(plus());
      expect(tickets()).toHaveValue('3');
      expect(total()).toHaveTextContent('₹1,497.00');

      await user.click(minus());
      expect(tickets()).toHaveValue('2');
      expect(total()).toHaveTextContent('₹998.00');
    });

    it('stops at the seats left: plus is disabled at the maximum', async () => {
      const { user } = await renderAndOpen();

      for (let i = 0; i < 4; i += 1) {
        await user.click(plus());
      }

      expect(tickets()).toHaveValue('5');
      expect(plus()).toBeDisabled();
      expect(total()).toHaveTextContent('₹2,495.00');
    });

    it('computes the total in cents (19.99 x 3 = 59.97)', async () => {
      const { user } = await renderAndOpen([makeEvent({ ...rockNight, ticketPrice: 19.99 })]);

      await user.clear(tickets());
      await user.type(tickets(), '3');

      expect(total()).toHaveTextContent('₹59.97');
    });

    it('accepts a typed whole number within the seats left', async () => {
      const { user } = await renderAndOpen();

      await user.clear(tickets());
      await user.type(tickets(), '4');

      expect(total()).toHaveTextContent('₹1,996.00');
      expect(tickets()).not.toHaveAttribute('aria-invalid');
      expect(confirm()).toBeEnabled();
    });

    it.each([
      ['0', 'Choose at least 1 ticket'],
      ['2.5', 'Enter a whole number of tickets'],
      ['abc', 'Enter a whole number of tickets'],
      ['-1', 'Enter a whole number of tickets'],
      ['6', 'Only 5 seats left'],
    ])('rejects "%s" with "%s" and disables Confirm', async (typed, message) => {
      const { user } = await renderAndOpen();

      await user.clear(tickets());
      await user.type(tickets(), typed);

      expect(tickets()).toHaveAttribute('aria-invalid', 'true');
      expect(tickets()).toHaveAccessibleDescription(message);
      expect(total()).toHaveTextContent('—');
      expect(confirm()).toBeDisabled();
    });

    it('asks for a number when the field is empty', async () => {
      const { user } = await renderAndOpen();

      await user.clear(tickets());

      expect(tickets()).toHaveAccessibleDescription('Enter the number of tickets');
      expect(confirm()).toBeDisabled();
    });

    it('plus and minus start again from 1 after an invalid entry', async () => {
      const { user } = await renderAndOpen();
      await user.clear(tickets());
      await user.type(tickets(), 'abc');

      await user.click(plus());

      expect(tickets()).toHaveValue('2');
      expect(confirm()).toBeEnabled();
    });

    it('says "1 seat left" when only one is left, with plus disabled', async () => {
      await renderAndOpen([makeEvent({ ...rockNight, seatsAvailable: 1 })]);

      expect(screen.getByText('1 seat left')).toBeInTheDocument();
      expect(plus()).toBeDisabled();
      expect(minus()).toBeDisabled();
    });
  });
});
