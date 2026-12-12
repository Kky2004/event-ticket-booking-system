import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Category, Event } from '../../../src/api/types';
import { EventCard } from '../../../src/components/events/EventCard';
import { makeEvent } from '../../helpers/factories';

/** Before the default event (2026-12-20T14:00Z). */
const NOW = new Date('2026-12-12T10:00:00.000Z');

function renderCard(
  overrides: Partial<Event> = {},
  onBook?: (event: Event) => void,
  now: Date = NOW,
) {
  const event = makeEvent(overrides);
  render(<EventCard event={event} onBook={onBook} now={now} />);
  return { event, card: screen.getByRole('article', { name: event.name }) };
}

describe('EventCard', () => {
  it('is an article named by the event name, shown as a heading', () => {
    const { card } = renderCard({ name: 'Rock Night' });

    expect(within(card).getByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
  });

  it.each<[Category, string]>([
    ['CONCERT', 'Concert'],
    ['CONFERENCE', 'Conference'],
    ['SPORTS', 'Sports'],
    ['THEATRE', 'Theatre'],
  ])('shows a readable badge for %s', (category, label) => {
    const { card } = renderCard({ category });

    expect(within(card).getByText(label)).toBeInTheDocument();
  });

  it('shows the venue', () => {
    const { card } = renderCard({ venue: 'City Arena, Pune' });

    expect(within(card).getByText('City Arena, Pune')).toBeInTheDocument();
  });

  it('shows the start in local time (Asia/Kolkata in tests) in a time element', () => {
    const { card } = renderCard({ dateTime: '2026-12-20T14:00:00.000Z' });

    const time = within(card).getByText(/^Sun, 20 Dec,? 2026, 7:30\spm$/);
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2026-12-20T14:00:00.000Z');
  });

  it('shows the price in INR with tabular numbers', () => {
    const { card } = renderCard({ ticketPrice: 1234.5 });

    const price = within(card).getByText('₹1,234.50');
    expect(price).toHaveClass('tabular');
  });

  describe('seats left', () => {
    it.each([
      [100, '100 seats left'],
      [10, '10 seats left'],
      [9, 'Only 9 left'],
      [1, 'Only 1 left'],
    ])('with %i seats it says "%s"', (seatsAvailable, text) => {
      const { card } = renderCard({ seatsAvailable });

      expect(within(card).getByText(text)).toBeInTheDocument();
    });

    it('with 0 seats a Sold out ribbon (real text, not a button) says so', () => {
      const { card } = renderCard({ seatsAvailable: 0 });

      const ribbon = within(card)
        .getAllByText('Sold out')
        .find((element) => element.closest('button') === null);
      expect(ribbon).toBeDefined();
      expect(ribbon).not.toHaveAttribute('aria-hidden');
    });
  });

  describe('Book button', () => {
    it('is a button that passes the event to onBook', async () => {
      const onBook = vi.fn();
      const { card, event } = renderCard({}, onBook);

      await userEvent.click(within(card).getByRole('button', { name: /book/i }));

      expect(onBook).toHaveBeenCalledWith(event);
    });

    it('does nothing without onBook', async () => {
      const { card } = renderCard();

      await userEvent.click(within(card).getByRole('button', { name: /book/i }));

      expect(card).toBeInTheDocument();
    });
  });

  it('renders text from the API as plain text, never as HTML', () => {
    const name = '<img src=x onerror="alert(1)"><b>Rock</b>';
    render(<EventCard event={makeEvent({ name, venue: '<script>bad()</script>' })} now={NOW} />);

    const card = screen.getByRole('article', { name });
    expect(within(card).getByRole('heading', { name })).toBeInTheDocument();
    expect(within(card).getByText('<script>bad()</script>')).toBeInTheDocument();
    expect(card.querySelector('img, b, script')).toBeNull();
  });

  describe('Book button states', () => {
    const START = '2026-12-20T14:00:00.000Z';

    it('is enabled and says Book for an upcoming event with seats, linked to the event name', () => {
      const { card } = renderCard({ dateTime: START, seatsAvailable: 5 });

      const button = within(card).getByRole('button', { name: 'Book' });
      expect(button).toBeEnabled();
      expect(button).toHaveAccessibleDescription('Rock Night');
    });

    it('is disabled and says Sold out at 0 seats, next to the Sold out ribbon', async () => {
      const onBook = vi.fn();
      const { card } = renderCard({ seatsAvailable: 0 }, onBook);

      const button = within(card).getByRole('button', { name: 'Sold out' });
      expect(button).toBeDisabled();
      expect(within(card).getAllByText('Sold out')).toHaveLength(2);
      await userEvent.click(button);
      expect(onBook).not.toHaveBeenCalled();
    });

    it('is disabled and says Event started exactly at the start time', () => {
      const { card } = renderCard({ dateTime: START }, undefined, new Date(START));

      expect(within(card).getByRole('button', { name: 'Event started' })).toBeDisabled();
    });

    it('is still enabled one second before the start', () => {
      const { card } = renderCard(
        { dateTime: START },
        undefined,
        new Date(Date.parse(START) - 1000),
      );

      expect(within(card).getByRole('button', { name: 'Book' })).toBeEnabled();
    });

    it('says Event started when the event is both started and sold out', () => {
      const { card } = renderCard(
        { dateTime: START, seatsAvailable: 0 },
        undefined,
        new Date('2026-12-21T00:00:00.000Z'),
      );

      expect(within(card).getByRole('button', { name: 'Event started' })).toBeDisabled();
      expect(within(card).queryByText('Sold out')).not.toBeInTheDocument();
    });
  });
});
