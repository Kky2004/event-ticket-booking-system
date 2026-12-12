import type { ReactElement, ReactNode } from 'react';
import type { Api } from './api';

/**
 * Makes the Api available to useApi below it.
 *
 * @param props - The Api and the children.
 * @returns The provider.
 */
export function ApiProvider(_props: { api: Api; children: ReactNode }): ReactElement {
  throw new Error('Not implemented');
}
