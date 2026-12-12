import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR } from '../../src/api/apiError';
import { DEFAULT_API_BASE_URL, createHttpClient } from '../../src/api/httpClient';
import type { HttpClientOptions } from '../../src/api/httpClient';
import type { Session } from '../../src/auth/tokenStorage';
import { createFakeAdapter } from '../helpers/fakeAdapter';
import type { FakeReply } from '../helpers/fakeAdapter';
import { makeToken } from '../helpers/tokens';

const TOKEN = makeToken({ sub: 'user-1', role: 'USER', exp: 4_102_444_800 });

const session: Session = {
  token: TOKEN,
  user: {
    id: 'user-1',
    email: 'asha@example.com',
    name: 'Asha',
    role: 'USER',
    createdAt: '2026-12-12T09:00:00.000Z',
  },
};

/** A client with a fake network and a fake session store. */
function setup(
  options: {
    current?: Session | null;
    reply?: FakeReply;
    baseURL?: string;
  } = {},
) {
  const fake = createFakeAdapter(options.reply ?? { status: 200, data: { ok: true } });
  const store = { load: vi.fn(() => options.current ?? null), clear: vi.fn() };
  const onUnauthorized = vi.fn();
  const clientOptions: HttpClientOptions = {
    session: store,
    onUnauthorized,
    adapter: fake.adapter,
  };
  if (options.baseURL !== undefined) {
    clientOptions.baseURL = options.baseURL;
  }
  const client = createHttpClient(clientOptions);
  return { client, requests: fake.requests, store, onUnauthorized };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('createHttpClient', () => {
  describe('base URL', () => {
    it('defaults to /api', async () => {
      const { client, requests } = setup();

      await client.get('/events');

      expect(DEFAULT_API_BASE_URL).toBe('/api');
      expect(requests[0]?.fullUrl).toBe('/api/events');
    });

    it('uses VITE_API_BASE_URL when it is set', async () => {
      vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/api');
      const { client, requests } = setup();

      await client.get('/events');

      expect(requests[0]?.fullUrl).toBe('https://api.example.com/api/events');
    });

    it('uses an explicit baseURL over the environment', async () => {
      vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/api');
      const { client, requests } = setup({ baseURL: '/v2' });

      await client.get('/events');

      expect(requests[0]?.fullUrl).toBe('/v2/events');
    });

    it('returns the response of a successful request', async () => {
      const { client } = setup({ reply: { status: 200, data: { events: [] } } });

      const response = await client.get('/events');

      expect(response.data).toEqual({ events: [] });
    });
  });

  describe('Authorization header', () => {
    it('sends the bearer token when a session exists', async () => {
      const { client, requests } = setup({ current: session });

      await client.get('/bookings/me');

      expect(requests[0]?.authorization).toBe(`Bearer ${TOKEN}`);
    });

    it('sends no Authorization header without a session', async () => {
      const { client, requests } = setup({ current: null });

      await client.post('/auth/login', { email: 'a@b.c', password: 'x' });

      expect(requests[0]?.authorization).toBeUndefined();
    });

    it('reads the session for every request, so logout and login take effect at once', async () => {
      const { client, requests, store } = setup({ current: session });

      await client.get('/events');
      store.load.mockReturnValue(null);
      await client.get('/events');

      expect(requests.map((request) => request.authorization)).toEqual([
        `Bearer ${TOKEN}`,
        undefined,
      ]);
    });

    it.each([
      ['another origin', 'https://evil.example/steal'],
      ['a protocol-relative URL', '//evil.example/steal'],
      ['a same-origin path outside the API', '/other/path'],
      ['a path that only starts with the base text', '/apix/events'],
      ['a path that climbs out of the API', '/api/../admin'],
    ])('never sends the token to %s', async (_label, url) => {
      const { client, requests } = setup({ current: session });

      await client.get(url, { baseURL: '' });

      expect(requests[0]?.authorization).toBeUndefined();
    });

    it('sends the token to the API base URL given as an absolute URL', async () => {
      const { client, requests } = setup({
        current: session,
        baseURL: 'https://api.example.com/api',
      });

      await client.get('/events');
      await client.get('https://api.example.com/api/bookings/me');
      await client.get('https://api.example.com/other');

      expect(requests.map((request) => request.authorization)).toEqual([
        `Bearer ${TOKEN}`,
        `Bearer ${TOKEN}`,
        undefined,
      ]);
    });

    it('sends the token to the base URL itself and to an absolute same-origin API URL', async () => {
      const { client, requests } = setup({ current: session });

      await client.get('');
      await client.get('http://localhost:3000/api/events', { baseURL: '' });

      expect(requests.map((request) => request.authorization)).toEqual([
        `Bearer ${TOKEN}`,
        `Bearer ${TOKEN}`,
      ]);
    });
  });

  describe('failures', () => {
    it('rejects with the backend error as an ApiError', async () => {
      const { client } = setup({
        reply: {
          status: 404,
          data: { error: { code: 'NOT_FOUND', message: 'Event not found' } },
        },
      });

      const failure: unknown = await client.get('/events/x').catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(ApiError);
      expect(failure).toMatchObject({ status: 404, code: 'NOT_FOUND', message: 'Event not found' });
    });

    it('rejects with NETWORK_ERROR when there is no response', async () => {
      const { client } = setup({ reply: 'network-error' });

      const failure: unknown = await client.get('/events').catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(ApiError);
      expect(failure).toMatchObject({ status: null, code: NETWORK_ERROR });
    });

    it('sets a request timeout', () => {
      const { client } = setup();

      expect(client.defaults.timeout).toBeGreaterThan(0);
    });
  });

  describe('401 handling', () => {
    const unauthorized: FakeReply = {
      status: 401,
      data: { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
    };

    it('clears the session, then calls onUnauthorized, for a 401 from the API', async () => {
      const { client, store, onUnauthorized } = setup({ current: session, reply: unauthorized });

      await client.get('/bookings/me').catch(() => undefined);

      expect(store.clear).toHaveBeenCalledTimes(1);
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
      expect(store.clear.mock.invocationCallOrder[0]).toBeLessThan(
        onUnauthorized.mock.invocationCallOrder[0] ?? 0,
      );
    });

    it('still rejects with the ApiError, so callers stop their spinners', async () => {
      const { client } = setup({ current: session, reply: unauthorized });

      const failure: unknown = await client.get('/bookings/me').catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(ApiError);
      expect(failure).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    });

    it.each([
      ['POST', '/events/e1/book'],
      ['PUT', '/events/e1'],
      ['DELETE', '/events/e1'],
      ['GET', '/auth/login'],
      ['POST', '/auth/register'],
    ])('logs out after a 401 from %s %s', async (method, url) => {
      const { client, store, onUnauthorized } = setup({ current: session, reply: unauthorized });

      await client.request({ method, url }).catch(() => undefined);

      expect(store.clear).toHaveBeenCalledTimes(1);
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
    });

    it('leaves a newer session alone: a 401 for a request sent with an older token', async () => {
      const newer: Session = {
        ...session,
        token: makeToken({ sub: 'user-2', exp: 4_102_444_800 }),
      };
      const { client, store, onUnauthorized, requests } = setup({ reply: unauthorized });
      store.load.mockReturnValueOnce(session).mockReturnValue(newer);

      const failure: unknown = await client.get('/bookings/me').catch((error: unknown) => error);

      expect(requests[0]?.authorization).toBe(`Bearer ${TOKEN}`);
      expect(failure).toMatchObject({ status: 401 });
      expect(store.clear).not.toHaveBeenCalled();
      expect(onUnauthorized).not.toHaveBeenCalled();
    });

    it('leaves a session made after a request that was sent without a token', async () => {
      const { client, store, onUnauthorized } = setup({ reply: unauthorized });
      store.load.mockReturnValueOnce(null).mockReturnValue(session);

      await client.get('/events/search').catch(() => undefined);

      expect(store.clear).not.toHaveBeenCalled();
      expect(onUnauthorized).not.toHaveBeenCalled();
    });

    it('logs out after a 401 whose body is not the backend format', async () => {
      const { client, store, onUnauthorized } = setup({
        current: session,
        reply: { status: 401, data: '<html>Unauthorized</html>' },
      });

      await client.get('/events').catch(() => undefined);

      expect(store.clear).toHaveBeenCalledTimes(1);
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
    });

    it.each(['/auth/login', '/auth/login/', '/auth/login?next=%2Fevents'])(
      'does not log out after a 401 from POST %s (wrong email or password)',
      async (url) => {
        const { client, store, onUnauthorized } = setup({
          current: null,
          reply: {
            status: 401,
            data: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
          },
        });

        const failure: unknown = await client
          .post(url, { email: 'asha@example.com', password: 'wrong' })
          .catch((error: unknown) => error);

        expect(failure).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
        expect(store.clear).not.toHaveBeenCalled();
        expect(onUnauthorized).not.toHaveBeenCalled();
      },
    );

    it('does not log out after a 401 from a URL outside the API', async () => {
      const { client, store, onUnauthorized } = setup({ current: session, reply: unauthorized });

      await client.get('https://elsewhere.example/thing').catch(() => undefined);

      expect(store.clear).not.toHaveBeenCalled();
      expect(onUnauthorized).not.toHaveBeenCalled();
    });

    it.each([
      [
        '403 FORBIDDEN',
        { status: 403, data: { error: { code: 'FORBIDDEN', message: 'Admins only' } } },
      ],
      [
        '403 NOT_BOOKING_OWNER',
        { status: 403, data: { error: { code: 'NOT_BOOKING_OWNER', message: 'Not yours' } } },
      ],
      ['404', { status: 404, data: { error: { code: 'NOT_FOUND', message: 'Event not found' } } }],
      ['500', { status: 500, data: { error: { code: 'INTERNAL_ERROR', message: 'Oops' } } }],
      ['a network error', 'network-error'],
    ] satisfies [string, FakeReply][])('does not log out after %s', async (_label, reply) => {
      const { client, store, onUnauthorized } = setup({ current: session, reply });

      const failure: unknown = await client.get('/bookings/me').catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(ApiError);
      expect(store.clear).not.toHaveBeenCalled();
      expect(onUnauthorized).not.toHaveBeenCalled();
    });
  });

  it('never writes to the console, so tokens cannot leak into logs', async () => {
    const methods = ['log', 'info', 'warn', 'error', 'debug'] as const;
    const spies = methods.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const ok = setup({ current: session });
    const failing = setup({
      current: session,
      reply: { status: 500, data: '<html>stack</html>' },
    });

    await ok.client.get('/bookings/me');
    await failing.client.get('/bookings/me').catch(() => undefined);

    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
