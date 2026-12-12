import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/apiError';
import { createAppServices } from '../src/appServices';
import { SESSION_STORAGE_KEY } from '../src/auth/tokenStorage';
import { createFakeAdapter } from './helpers/fakeAdapter';
import { makeSession } from './helpers/sessions';

describe('createAppServices', () => {
  it('sends the token of the session saved in its storage', async () => {
    const { adapter, requests } = createFakeAdapter({ status: 200, data: { bookings: [] } });
    const services = createAppServices({ adapter, baseURL: '/api' });
    const session = makeSession();
    services.storage.save(session);

    await services.api.bookings.listMine();

    expect(requests[0]?.authorization).toBe(`Bearer ${session.token}`);
  });

  it('clears the session and notifies the 401 signal when the API answers 401', async () => {
    const { adapter } = createFakeAdapter({
      status: 401,
      data: { error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } },
    });
    const services = createAppServices({ adapter, baseURL: '/api' });
    services.storage.save(makeSession());
    const listener = vi.fn();
    services.unauthorized.subscribe(listener);

    await expect(services.api.bookings.listMine()).rejects.toBeInstanceOf(ApiError);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('creates separate services on each call', () => {
    const first = createAppServices();
    const second = createAppServices();

    expect(first.unauthorized).not.toBe(second.unauthorized);
    expect(first.api).not.toBe(second.api);
  });
});
