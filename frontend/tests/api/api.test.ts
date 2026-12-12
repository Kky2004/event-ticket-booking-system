import { describe, expect, it } from 'vitest';
import { createApi } from '../../src/api/api';
import { httpWith } from '../helpers/apiHarness';
import { makeMyBooking } from '../helpers/factories';

describe('createApi', () => {
  it('groups the auth, events and bookings APIs on one HTTP client', async () => {
    const { http, requests } = httpWith({ status: 200, data: { bookings: [makeMyBooking()] } });

    const api = createApi(http);
    await api.bookings.listMine();

    expect(Object.keys(api).sort()).toEqual(['auth', 'bookings', 'events']);
    expect(typeof api.auth.login).toBe('function');
    expect(typeof api.events.search).toBe('function');
    expect(requests[0]?.fullUrl).toBe('/api/bookings/me');
  });
});
