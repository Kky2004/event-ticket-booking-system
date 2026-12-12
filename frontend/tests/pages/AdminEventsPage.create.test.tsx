import { act, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Event } from '../../src/api/types';
import { AdminEventsPage } from '../../src/pages/AdminEventsPage';
import { deferred } from '../helpers/deferred';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession, makeUser } from '../helpers/sessions';
import { renderWithProviders } from '../helpers/renderWithProviders';

/** 2026-12-12 15:30 in Asia/Kolkata. */
const NOW = new Date('2026-12-12T10:00:00.000Z');

const created = makeEvent({
  id: 'new-1',
  eventCode: 'ROCK-2027',
  name: 'Rock Night',
  dateTime: '2026-12-20T14:00:00.000Z',
});

async function openForm(api: FakeApi = apiListing([], [created])) {
  const rendered = renderWithProviders(
    <Routes>
      <Route path="/admin/events" element={<AdminEventsPage />} />
    </Routes>,
    { route: '/admin/events', api, session: makeSession(makeUser({ role: 'ADMIN' })) },
  );
  await screen.findByText('No upcoming events');
  await rendered.user.click(screen.getByRole('button', { name: 'New event' }));
  return rendered;
}

function apiListing(...replies: Event[][]): FakeApi {
  const api = createFakeApi();
  for (const reply of replies) {
    api.events.search.mockResolvedValueOnce(reply);
  }
  return api;
}

const dialog = () => screen.getByRole('dialog', { name: 'New event' });
const field = (label: string) => within(dialog()).getByLabelText(label);
const category = () => within(dialog()).getByRole('combobox', { name: 'Category' });
const submit = () => within(dialog()).getByRole('button', { name: 'Create event' });

type User = Awaited<ReturnType<typeof openForm>>['user'];

async function fillValid(user: User) {
  await user.type(field('Event code'), ' ROCK-2027 ');
  await user.type(field('Name'), ' Rock Night ');
  await user.type(field('Venue'), 'City Arena');
  await user.selectOptions(category(), 'Concert');
  await user.type(field('Date and time'), '2026-12-20T19:30');
  await user.type(field('Ticket price'), '499.50');
  await user.type(field('Seats available'), '100');
}

async function replace(user: User, label: string, value: string) {
  await user.clear(field(label));
  await user.click(field(label));
  await user.paste(value);
}

describe('AdminEventsPage: create an event', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(NOW);
  });

  describe('the form', () => {
    it('opens "New event" with every field labelled, focus on Event code', async () => {
      await openForm();

      expect(dialog()).toHaveAttribute('aria-modal', 'true');
      expect(field('Event code')).toHaveFocus();
      expect(field('Name')).toHaveValue('');
      expect(field('Venue')).toHaveValue('');
      expect(field('Date and time')).toHaveAttribute('type', 'datetime-local');
      expect(field('Ticket price')).toHaveAttribute('inputmode', 'decimal');
      expect(field('Seats available')).toHaveAttribute('inputmode', 'numeric');
      expect(
        within(category())
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Choose a category', 'Concert', 'Conference', 'Sports', 'Theatre']);
      expect(category()).toHaveValue('');
    });

    it('closes with Cancel without a request', async () => {
      const api = apiListing([]);
      const { user } = await openForm(api);

      await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.events.create).not.toHaveBeenCalled();
    });
  });

  describe('client checks (same rules as the backend)', () => {
    it('requires every field and sends nothing', async () => {
      const api = apiListing([]);
      const { user } = await openForm(api);

      await user.click(submit());

      for (const [label, message] of [
        ['Event code', 'Event code is required'],
        ['Name', 'Name is required'],
        ['Venue', 'Venue is required'],
        ['Date and time', 'Date and time is required'],
        ['Ticket price', 'Ticket price is required'],
        ['Seats available', 'Seats available is required'],
      ] as const) {
        expect(field(label)).toHaveAttribute('aria-invalid', 'true');
        expect(field(label)).toHaveAccessibleDescription(message);
      }
      expect(category()).toHaveAccessibleDescription('Category is required');
      expect(api.events.create).not.toHaveBeenCalled();
    });

    it('treats text of only spaces as missing', async () => {
      const { user } = await openForm();
      await fillValid(user);

      await replace(user, 'Name', '   ');
      await user.click(submit());

      expect(field('Name')).toHaveAccessibleDescription('Name is required');
    });

    it.each([
      ['Event code', 50, 'Event code must be at most 50 characters'],
      ['Name', 200, 'Name must be at most 200 characters'],
      ['Venue', 200, 'Venue must be at most 200 characters'],
    ])('limits %s to %i characters', async (label, max, message) => {
      const api = apiListing([], [created]);
      api.events.create.mockReturnValue(new Promise<Event>(() => undefined));
      const { user } = await openForm(api);
      await fillValid(user);

      await replace(user, label, 'x'.repeat(max + 1));
      await user.click(submit());
      expect(field(label)).toHaveAccessibleDescription(message);
      expect(api.events.create).not.toHaveBeenCalled();

      await replace(user, label, 'x'.repeat(max));
      await user.click(submit());
      expect(api.events.create).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['19.999', 'Ticket price must be a number with at most 2 decimal places, e.g. 19.99'],
      ['-5', 'Ticket price must be a number with at most 2 decimal places, e.g. 19.99'],
      ['abc', 'Ticket price must be a number with at most 2 decimal places, e.g. 19.99'],
      ['100000000', 'Ticket price must be less than 100000000'],
    ])('rejects the price "%s"', async (price, message) => {
      const { user } = await openForm();
      await fillValid(user);

      await replace(user, 'Ticket price', price);
      await user.click(submit());

      expect(field('Ticket price')).toHaveAccessibleDescription(message);
    });

    it.each([
      ['2.5', 'Seats available must be a whole number'],
      ['-1', 'Seats available must be a whole number'],
      ['2147483648', 'Seats available must be at most 2147483647'],
    ])('rejects the seats "%s"', async (seats, message) => {
      const { user } = await openForm();
      await fillValid(user);

      await replace(user, 'Seats available', seats);
      await user.click(submit());

      expect(field('Seats available')).toHaveAccessibleDescription(message);
    });

    it('accepts the largest price (99999999.99) and seats (2147483647)', async () => {
      const api = apiListing([], [created]);
      api.events.create.mockReturnValue(new Promise<Event>(() => undefined));
      const { user } = await openForm(api);
      await fillValid(user);
      await replace(user, 'Ticket price', '99999999.99');
      await replace(user, 'Seats available', '2147483647');

      await user.click(submit());

      expect(api.events.create).toHaveBeenCalledWith(
        expect.objectContaining({ ticketPrice: 99999999.99, seatsAvailable: 2147483647 }),
      );
    });

    it('requires a date and time in the future', async () => {
      const api = apiListing([]);
      const { user } = await openForm(api);
      await fillValid(user);

      await replace(user, 'Date and time', '2026-12-12T15:30');
      await user.click(submit());

      expect(field('Date and time')).toHaveAccessibleDescription(
        'Event date and time must be in the future',
      );
      expect(api.events.create).not.toHaveBeenCalled();
    });

    it('clears an error once the field is fixed and the form is sent again', async () => {
      const api = apiListing([], [created]);
      api.events.create.mockReturnValue(new Promise<Event>(() => undefined));
      const { user } = await openForm(api);
      await fillValid(user);
      await replace(user, 'Seats available', 'x');
      await user.click(submit());

      await replace(user, 'Seats available', '5');
      await user.click(submit());

      expect(field('Seats available')).not.toHaveAttribute('aria-invalid');
      expect(api.events.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('creating', () => {
    it('sends trimmed text, the local date and time as ISO, and numbers', async () => {
      const api = apiListing([], [created]);
      api.events.create.mockResolvedValue(created);
      const { user } = await openForm(api);
      await fillValid(user);

      await user.click(submit());

      expect(api.events.create).toHaveBeenCalledWith({
        eventCode: 'ROCK-2027',
        name: 'Rock Night',
        venue: 'City Arena',
        category: 'CONCERT',
        dateTime: '2026-12-20T14:00:00.000Z',
        ticketPrice: 499.5,
        seatsAvailable: 100,
      });
    });

    it('closes, shows a toast and reloads the list in place', async () => {
      const api = apiListing([], [created]);
      api.events.create.mockResolvedValue(created);
      const { user } = await openForm(api);
      await fillValid(user);

      await user.click(submit());

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent(
        'Created Rock Night.',
      );
      expect(await screen.findByRole('table', { name: 'Events' })).toHaveTextContent('ROCK-2027');
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });

    it('disables "Create event" while sending, so a second click sends nothing', async () => {
      const request = deferred<Event>();
      const api = apiListing([], [created]);
      api.events.create.mockReturnValue(request.promise);
      const { user } = await openForm(api);
      await fillValid(user);

      await user.click(submit());

      const pending = within(dialog()).getByRole('button', { name: /creating…/i });
      expect(pending).toBeDisabled();
      await user.click(pending);
      expect(api.events.create).toHaveBeenCalledTimes(1);
      await act(async () => {
        request.resolve(created);
        await request.promise;
      });
    });
  });
});
