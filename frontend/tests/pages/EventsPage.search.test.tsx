import { screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { EventsPage } from '../../src/pages/EventsPage';
import { makeEvent } from '../helpers/factories';
import { createFakeApi } from '../helpers/fakeApi';
import { makeSession } from '../helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  renderWithProviders,
} from '../helpers/renderWithProviders';

function renderPage(route = '/events') {
  const api = createFakeApi();
  api.events.search.mockResolvedValue([makeEvent()]);
  const result = renderWithProviders(
    <>
      <Routes>
        <Route path="/events" element={<EventsPage />} />
      </Routes>
      <LocationDisplay />
    </>,
    { route, api, session: makeSession() },
  );
  return result;
}

const form = () => screen.getByRole('search', { name: 'Search events' });
const field = (label: string) => within(form()).getByLabelText(label);
const searchButton = () => within(form()).getByRole('button', { name: 'Search' });
const resetButton = () => within(form()).getByRole('button', { name: 'Reset' });

describe('EventsPage search filters', () => {
  it('has a labelled search form with every filter', () => {
    renderPage();

    expect(field('Name')).toHaveAttribute('type', 'search');
    expect(field('Venue')).toHaveAttribute('type', 'search');
    expect(field('From')).toHaveAttribute('type', 'date');
    expect(field('To')).toHaveAttribute('type', 'date');
    expect(field('Min price')).toHaveAttribute('inputmode', 'decimal');
    expect(field('Max price')).toHaveAttribute('inputmode', 'decimal');
    const category = within(form()).getByRole('combobox', { name: 'Category' });
    expect(
      within(category)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['All categories', 'Concert', 'Conference', 'Sports', 'Theatre']);
    expect(category).toHaveValue('');
  });

  it('puts the filters in the URL and searches with them', async () => {
    const { user, api } = renderPage();
    await screen.findByRole('list', { name: 'Events' });

    await user.type(field('Name'), '  rock ');
    await user.type(field('Venue'), 'Arena');
    await user.selectOptions(within(form()).getByRole('combobox', { name: 'Category' }), 'Concert');
    await user.type(field('From'), '2026-12-20');
    await user.type(field('To'), '2026-12-21');
    await user.type(field('Min price'), '100');
    await user.type(field('Max price'), '999.50');
    await user.click(searchButton());

    expect(currentLocation()).toBe(
      '/events?name=rock&venue=Arena&category=CONCERT&from=2026-12-20&to=2026-12-21&minPrice=100&maxPrice=999.50',
    );
    await waitFor(() => {
      expect(api.events.search).toHaveBeenLastCalledWith({
        name: 'rock',
        venue: 'Arena',
        category: 'CONCERT',
        from: '2026-12-19T18:30:00.000Z',
        to: '2026-12-21T18:29:59.999Z',
        minPrice: '100',
        maxPrice: '999.50',
      });
    });
  });

  it('leaves empty filters out of the URL and the request', async () => {
    const { user, api } = renderPage();
    await screen.findByRole('list', { name: 'Events' });

    await user.type(field('Venue'), 'Arena');
    await user.type(field('Name'), '   ');
    await user.click(searchButton());

    expect(currentLocation()).toBe('/events?venue=Arena');
    await waitFor(() => {
      expect(api.events.search).toHaveBeenLastCalledWith({ venue: 'Arena' });
    });
  });

  it('searches when Enter is pressed in a field', async () => {
    const { user } = renderPage();

    await user.type(field('Name'), 'jazz{Enter}');

    expect(currentLocation()).toBe('/events?name=jazz');
  });

  it('runs the search again when Search is pressed with unchanged filters', async () => {
    const { user, api } = renderPage('/events?name=rock');
    await screen.findByRole('list', { name: 'Events' });
    expect(api.events.search).toHaveBeenCalledTimes(1);

    await user.click(searchButton());

    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledTimes(2);
    });
    expect(api.events.search).toHaveBeenLastCalledWith({ name: 'rock' });
    expect(currentLocation()).toBe('/events?name=rock');
  });

  it('Reset clears every field, the URL and the search', async () => {
    const { user, api } = renderPage(
      '/events?name=rock&category=SPORTS&from=2026-12-20&minPrice=5',
    );
    await screen.findByRole('list', { name: 'Events' });

    await user.click(resetButton());

    expect(currentLocation()).toBe('/events');
    for (const label of ['Name', 'Venue', 'From', 'To', 'Min price', 'Max price']) {
      expect(field(label)).toHaveValue('');
    }
    expect(within(form()).getByRole('combobox', { name: 'Category' })).toHaveValue('');
    await waitFor(() => {
      expect(api.events.search).toHaveBeenLastCalledWith({});
    });
  });

  it('Reset also clears values that were typed but not searched yet', async () => {
    const { user } = renderPage();

    await user.type(field('Name'), 'rock');
    await user.click(resetButton());

    expect(field('Name')).toHaveValue('');
    expect(currentLocation()).toBe('/events');
  });

  describe('on small screens', () => {
    it('hides the filters behind a Filters toggle that controls the form', async () => {
      const { user } = renderPage();
      const toggle = screen.getByRole('button', { name: 'Filters' });

      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(toggle).toHaveAttribute('aria-controls', form().id);
      expect(form()).toHaveClass('hidden', 'md:block');

      await user.click(toggle);

      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(form()).not.toHaveClass('hidden');
    });
  });
});
