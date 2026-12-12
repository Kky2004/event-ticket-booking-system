import { createContext, useContext } from 'react';
import type { Api } from './api';

/** Holds the Api for the component tree; set by ApiProvider. */
export const ApiContext = createContext<Api | null>(null);

/**
 * The Api to call the backend with. Components get the Api only through this hook, so tests
 * can pass a fake.
 *
 * @returns The Api from the nearest ApiProvider.
 * @throws {Error} If there is no ApiProvider above.
 */
export function useApi(): Api {
  const api = useContext(ApiContext);
  if (api === null) {
    throw new Error('useApi must be used inside ApiProvider');
  }
  return api;
}
