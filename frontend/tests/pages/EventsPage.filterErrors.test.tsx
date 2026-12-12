import { screen, waitFor, within } from '@testing-library/react';
import { Link, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/apiError';
import type { ErrorDetail } from '../../src/api/apiError';
import { EventsPage } from '../../src/pages/EventsPage';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  renderWithProviders,
} from '../helpers/renderWithProviders';

function apiReturningEvents(): FakeApi {
  const api = createFakeApi();
  api.events.search.mockResolvedValue([makeEvent()]);
  return api;
}

function renderPage(route = '/events', api: FakeApi = apiReturningEvents()) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/events" element={<EventsPage />} />
      </Routes>
      <Link to="/events?venue=Stadium&category=SPORTS">Test: go to stadium sports</Link>
      <LocationDisplay />
    </>,
    { route, api, session: makeSession() },
  );
}

function validationError(details: ErrorDetail[]): ApiError {
  return new ApiError({
    status: 400,
    code: 'VALIDATION_ERROR',
    message: 'Request validation failed',
    details,
  });
}

const form = () => screen.getByRole('search', { name: 'Search events' });
const field = (label: string) => within(form()).getByLabelText(label);
const category = () => within(form()).getByRole('combobox', { name: 'Category' });
const search = () => within(form()).getByRole('button', { name: 'Search' });

const BAD_PRICE = 'Min price must be a decimal number with at most 2 decimal places, e.g. 19.99';

describe('EventsPage filter errors (client checks)', () => {
  it('shows the error on the field and sends nothing', async () => {
    const { user, api } = renderPage();
    await screen.findByRole('list', { name: 'Events' });

    await user.type(field('Min price'), '19.999');
    await user.click(search());

    expect(field('Min price')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Min price')).toHaveAccessibleDescription(BAD_PRICE);
    expect(currentLocation()).toBe('/events');
    expect(api.events.search).toHaveBeenCalledTimes(1);
  });

  it('checks that min price is not above max price', async () => {
    const { user } = renderPage();

    await user.type(field('Min price'), '500');
    await user.type(field('Max price'), '100');
    await user.click(search());

    expect(field('Min price')).toHaveAccessibleDescription(
      'Min price must not be greater than Max price',
    );
    expect(currentLocation()).toBe('/events');
  });

  it('checks that From is not after To', async () => {
    const { user } = renderPage();

    await user.type(field('From'), '2026-12-22');
    await user.type(field('To'), '2026-12-21');
    await user.click(search());

    expect(field('From')).toHaveAccessibleDescription('From must not be later than To');
    expect(currentLocation()).toBe('/events');
  });

  it('clears the error once fixed and then searches', async () => {
    const { user, api } = renderPage();
    await user.type(field('Min price'), 'abc');
    await user.click(search());

    await user.clear(field('Min price'));
    await user.type(field('Min price'), '10');
    await user.click(search());

    expect(field('Min price')).not.toHaveAttribute('aria-invalid');
    expect(currentLocation()).toBe('/events?minPrice=10');
    await waitFor(() => {
      expect(api.events.search).toHaveBeenLastCalledWith({ minPrice: '10' });
    });
  });

  it('Reset removes the errors', async () => {
    const { user } = renderPage();
    await user.type(field('Min price'), 'abc');
    await user.click(search());

    await user.click(within(form()).getByRole('button', { name: 'Reset' }));

    expect(field('Min price')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(BAD_PRICE)).not.toBeInTheDocument();
  });
});

describe('EventsPage filter errors (from the server)', () => {
  it('shows VALIDATION_ERROR details on the matching fields', async () => {
    const api = createFakeApi();
    api.events.search.mockResolvedValueOnce([makeEvent()]).mockRejectedValueOnce(
      validationError([
        { path: 'name', message: 'Name contains unsupported characters' },
        { path: 'maxPrice', message: 'Max price is out of range' },
      ]),
    );
    const { user } = renderPage('/events', api);
    await screen.findByRole('list', { name: 'Events' });

    await user.type(field('Name'), 'rock');
    await user.type(field('Max price'), '10');
    await user.click(search());

    expect(await screen.findByText('Name contains unsupported characters')).toBeInTheDocument();
    expect(field('Name')).toHaveAccessibleDescription('Name contains unsupported characters');
    expect(field('Max price')).toHaveAccessibleDescription('Max price is out of range');
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Some filters are not valid. Fix the highlighted fields.');
    expect(within(alert).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('shows details that match no field in the alert', async () => {
    const api = createFakeApi();
    api.events.search.mockRejectedValue(
      validationError([{ path: 'sort', message: 'Unknown search parameter' }]),
    );
    renderPage('/events', api);

    expect(await screen.findByRole('alert')).toHaveTextContent('Unknown search parameter');
  });

  it('removes server field errors when a new search starts', async () => {
    const api = createFakeApi();
    api.events.search
      .mockRejectedValueOnce(validationError([{ path: 'name', message: 'Name is odd' }]))
      .mockResolvedValueOnce([makeEvent()]);
    const { user } = renderPage('/events?name=x', api);
    await screen.findByText('Name is odd');

    await user.clear(field('Name'));
    await user.type(field('Name'), 'rock');
    await user.click(search());

    await screen.findByRole('list', { name: 'Events' });
    expect(screen.queryByText('Name is odd')).not.toBeInTheDocument();
    expect(field('Name')).not.toHaveAttribute('aria-invalid');
  });
});

describe('EventsPage filters from the URL', () => {
  it('fills the form from the URL on load (a reload keeps the search)', async () => {
    renderPage(
      '/events?name=rock&venue=Arena&category=SPORTS&from=2026-12-20&to=2026-12-21&minPrice=5&maxPrice=50.5',
    );
    await screen.findByRole('list', { name: 'Events' });

    expect(field('Name')).toHaveValue('rock');
    expect(field('Venue')).toHaveValue('Arena');
    expect(category()).toHaveValue('SPORTS');
    expect(field('From')).toHaveValue('2026-12-20');
    expect(field('To')).toHaveValue('2026-12-21');
    expect(field('Min price')).toHaveValue('5');
    expect(field('Max price')).toHaveValue('50.5');
  });

  it('follows the URL when it changes (back and forward)', async () => {
    const { user } = renderPage('/events?name=rock');
    await screen.findByRole('list', { name: 'Events' });

    await user.click(screen.getByRole('link', { name: 'Test: go to stadium sports' }));

    expect(field('Name')).toHaveValue('');
    expect(field('Venue')).toHaveValue('Stadium');
    expect(category()).toHaveValue('SPORTS');
  });

  it('ignores an unknown category in the URL', async () => {
    const api = apiReturningEvents();
    renderPage('/events?category=OPERA&venue=Arena', api);
    await screen.findByRole('list', { name: 'Events' });

    expect(category()).toHaveValue('');
    expect(api.events.search).toHaveBeenCalledWith({ venue: 'Arena' });
  });

  it('shows the errors of invalid filters in the URL and sends nothing', async () => {
    const api = apiReturningEvents();
    renderPage('/events?minPrice=abc&from=2026-02-30', api);

    expect(field('Min price')).toHaveValue('abc');
    expect(field('Min price')).toHaveAccessibleDescription(BAD_PRICE);
    expect(field('From')).toHaveAccessibleDescription('From must be a valid date');
    expect(screen.getByText('Fix the highlighted filters to see events.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await Promise.resolve();
    expect(api.events.search).not.toHaveBeenCalled();
  });
});
