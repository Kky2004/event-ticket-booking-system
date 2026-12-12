import type { ReactElement } from 'react';
import type { SearchFilters as Filters } from '../../lib/searchQuery';

/** Props of SearchFilters. */
export interface SearchFiltersProps {
  /** The filters to start from (those in the URL). */
  initial: Filters;
  /** Called with the form's values when the user searches. */
  onSearch: (filters: Filters) => void;
  /** Called when the user clears every filter. */
  onReset: () => void;
}

/**
 * The search form: name, venue, category, from/to dates and min/max price, with Search and
 * Reset. On small screens it collapses behind a "Filters" button.
 *
 * @param _props - Initial values and the search/reset handlers.
 * @returns The form.
 */
export function SearchFilters(_props: SearchFiltersProps): ReactElement {
  throw new Error('Not implemented');
}
