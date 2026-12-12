import type { AxiosInstance } from 'axios';
import { createHttpClient } from '../../src/api/httpClient';
import { createFakeAdapter } from './fakeAdapter';
import type { FakeReply, RecordedRequest } from './fakeAdapter';

/**
 * The app's real HTTP client (base URL /api, no session) on a fake network.
 *
 * @param reply - The canned reply for every request.
 * @returns The client and the requests it sent.
 */
export function httpWith(reply: FakeReply): { http: AxiosInstance; requests: RecordedRequest[] } {
  const fake = createFakeAdapter(reply);
  const http = createHttpClient({
    baseURL: '/api',
    session: { load: () => null, clear: () => undefined },
    onUnauthorized: () => undefined,
    adapter: fake.adapter,
  });
  return { http, requests: fake.requests };
}
