import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';

/** What a request looked like when it reached the (fake) network. */
export interface RecordedRequest {
  /** Upper-case HTTP method. */
  method: string;
  /** The URL as passed to axios (before the base URL). */
  url: string | undefined;
  /** Base URL + URL + serialised query string, as axios would send it. */
  fullUrl: string;
  /** Query parameters as passed to axios. */
  params: unknown;
  /** The JSON body, parsed back; undefined when there is none. */
  body: unknown;
  /** The Authorization header, if any. */
  authorization: string | undefined;
}

/** A canned response, or a request that never gets a response. */
export type FakeReply = { status: number; data?: unknown } | 'network-error';

/**
 * Creates an axios adapter that records every request and answers with canned replies, so API
 * code is tested without a network or a mocking library.
 *
 * @param reply - The reply for every request, or a function choosing one per request (it may
 *   return a promise, to answer later).
 * @returns The adapter and the list of recorded requests.
 */
export function createFakeAdapter(
  reply: FakeReply | ((request: RecordedRequest) => FakeReply | Promise<FakeReply>) = {
    status: 200,
    data: {},
  },
): { adapter: AxiosAdapter; requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];

  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const request = record(config);
    requests.push(request);
    const answer = typeof reply === 'function' ? await reply(request) : reply;

    if (answer === 'network-error') {
      return Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {}));
    }
    const response: AxiosResponse = {
      data: answer.data,
      status: answer.status,
      statusText: '',
      headers: {},
      config,
      request: {},
    };
    const accepted = config.validateStatus ? config.validateStatus(answer.status) : true;
    if (accepted) {
      return Promise.resolve(response);
    }
    const code = answer.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST;
    return Promise.reject(
      new AxiosError(
        `Request failed with status code ${String(answer.status)}`,
        code,
        config,
        {},
        response,
      ),
    );
  };

  return { adapter, requests };
}

function record(config: InternalAxiosRequestConfig): RecordedRequest {
  const rawBody: unknown = config.data;
  const authorization = AxiosHeaders.from(config.headers).get('Authorization');
  return {
    method: (config.method ?? 'get').toUpperCase(),
    url: config.url,
    fullUrl: axios.getUri(config),
    params: config.params,
    body: typeof rawBody === 'string' && rawBody !== '' ? JSON.parse(rawBody) : rawBody,
    authorization: typeof authorization === 'string' ? authorization : undefined,
  };
}
