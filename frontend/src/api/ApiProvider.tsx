import type { ReactElement, ReactNode } from 'react';
import type { Api } from './api';
import { ApiContext } from './apiContext';

/**
 * Makes the Api available to useApi below it.
 *
 * @param props - The Api and the children.
 * @returns The provider.
 */
export function ApiProvider({ api, children }: { api: Api; children: ReactNode }): ReactElement {
  return <ApiContext value={api}>{children}</ApiContext>;
}
