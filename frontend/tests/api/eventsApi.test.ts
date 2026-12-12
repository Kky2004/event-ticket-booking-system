import { describe, expect, it } from 'vitest';
import { createEventsApi } from '../../src/api/eventsApi';
import type { EventInput } from '../../src/api/types';
import { httpWith } from '../helpers/apiHarness';
import { makeEvent } from '../helpers/factories';

const event = makeEvent();
const EVENT_ID = event.id;

const input: EventInput = {
  eventCode: 'summer-fest',
  name: 'Summer Fest',
  venue: 'City Arena',
  category: 'CONCERT',
  dateTime: '2027-06-20T18:30:00.000Z',
  ticketPrice: 19.99,
  seatsAvailable: 100,
};

describe('eventsApi', () => {
  describe('search', () => {
    it('GETs /api/events/search with no query string when no filter is set', async () => {
      const { http, requests } = httpWith({ status: 200, data: { events: [event] } });

      const events = await createEventsApi(http).search({});

      expect(requests[0]).toMatchObject({ method: 'GET', fullUrl: '/api/events/search' });
      expect(events).toEqual([event]);
    });

    it('sends every set filter as a query parameter', async () => {
      const { http, requests } = httpWith({ status: 200, data: { events: [] } });

      await createEventsApi(http).search({
        name: 'rock night',
        venue: 'arena',
        category: 'CONCERT',
        from: '2026-12-19T18:30:00.000Z',
        to: '2026-12-20T18:29:59.999Z',
        minPrice: '10',
        maxPrice: '99.50',
      });

      expect(requests[0]?.params).toEqual({
        name: 'rock night',
        venue: 'arena',
        category: 'CONCERT',
        from: '2026-12-19T18:30:00.000Z',
        to: '2026-12-20T18:29:59.999Z',
        minPrice: '10',
        maxPrice: '99.50',
      });
      expect(requests[0]?.fullUrl).toContain('/api/events/search?name=rock+night&venue=arena');
    });

    it('leaves out filters that are undefined or empty', async () => {
      const { http, requests } = httpWith({ status: 200, data: { events: [] } });

      await createEventsApi(http).search({ name: 'rock', venue: '', minPrice: undefined });

      expect(requests[0]?.params).toEqual({ name: 'rock' });
      expect(requests[0]?.fullUrl).toBe('/api/events/search?name=rock');
    });

    it('returns an empty list as is', async () => {
      const { http } = httpWith({ status: 200, data: { events: [] } });

      await expect(createEventsApi(http).search({})).resolves.toEqual([]);
    });
  });

  describe('create', () => {
    it('POSTs the event to /api/events and returns it', async () => {
      const { http, requests } = httpWith({ status: 201, data: { event } });

      const created = await createEventsApi(http).create(input);

      expect(requests[0]).toMatchObject({ method: 'POST', fullUrl: '/api/events', body: input });
      expect(created).toEqual(event);
    });

    it('rejects with EVENT_CODE_TAKEN', async () => {
      const { http } = httpWith({
        status: 409,
        data: {
          error: {
            code: 'EVENT_CODE_TAKEN',
            message: 'An event with this event code already exists',
          },
        },
      });

      await expect(createEventsApi(http).create(input)).rejects.toMatchObject({
        status: 409,
        code: 'EVENT_CODE_TAKEN',
      });
    });
  });

  describe('update', () => {
    it('PUTs only the given changes to /api/events/:id and returns the event', async () => {
      const updated = makeEvent({ ticketPrice: 24.5 });
      const { http, requests } = httpWith({ status: 200, data: { event: updated } });

      const result = await createEventsApi(http).update(EVENT_ID, { ticketPrice: 24.5 });

      expect(requests[0]).toMatchObject({
        method: 'PUT',
        fullUrl: `/api/events/${EVENT_ID}`,
        body: { ticketPrice: 24.5 },
      });
      expect(result).toEqual(updated);
    });
  });

  describe('remove', () => {
    it('DELETEs /api/events/:id and resolves with nothing on 204', async () => {
      const { http, requests } = httpWith({ status: 204, data: '' });

      await expect(createEventsApi(http).remove(EVENT_ID)).resolves.toBeUndefined();

      expect(requests[0]).toMatchObject({ method: 'DELETE', fullUrl: `/api/events/${EVENT_ID}` });
    });

    it('rejects with EVENT_HAS_BOOKINGS', async () => {
      const { http } = httpWith({
        status: 409,
        data: {
          error: {
            code: 'EVENT_HAS_BOOKINGS',
            message: 'This event has bookings and cannot be deleted',
          },
        },
      });

      await expect(createEventsApi(http).remove(EVENT_ID)).rejects.toMatchObject({
        code: 'EVENT_HAS_BOOKINGS',
      });
    });
  });

  describe('addSeats', () => {
    it('POSTs { seats } to /api/events/:id/add-seats and returns the event', async () => {
      const updated = makeEvent({ seatsAvailable: 150 });
      const { http, requests } = httpWith({ status: 200, data: { event: updated } });

      const result = await createEventsApi(http).addSeats(EVENT_ID, 50);

      expect(requests[0]).toMatchObject({
        method: 'POST',
        fullUrl: `/api/events/${EVENT_ID}/add-seats`,
        body: { seats: 50 },
      });
      expect(result).toEqual(updated);
    });
  });

  it('encodes the event id in the path', async () => {
    const { http, requests } = httpWith({ status: 200, data: { event } });
    const api = createEventsApi(http);

    await api.update('a/b?c', { name: 'x' });
    await api.addSeats('a/b?c', 1);

    expect(requests.map((request) => request.fullUrl)).toEqual([
      '/api/events/a%2Fb%3Fc',
      '/api/events/a%2Fb%3Fc/add-seats',
    ]);
  });
});
