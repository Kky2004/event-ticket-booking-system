import { useMemo } from 'react';
import type { ReactElement } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Event } from '../api/types';
import { EventCard } from '../components/events/EventCard';
import { SearchFilters } from '../components/events/SearchFilters';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { useEventSearch } from '../hooks/useEventSearch';
import { filtersFromParams, filtersToParams, toApiQuery } from '../lib/searchQuery';
import type { SearchFilters as Filters } from '../lib/searchQuery';

/**
 * The upcoming events dashboard: reads the filters from the URL, loads the matching events
 * and shows them as a responsive grid of cards, with loading, empty and error states.
 *
 * @returns The page.
 */
export function EventsPage(): ReactElement {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsKey = searchParams.toString();
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(paramsKey)), [paramsKey]);
  const query = useMemo(() => toApiQuery(filters), [filters]);
  const hasFilters = filtersToParams(filters).size > 0;
  const { state, retry } = useEventSearch(query);

  /** New filters go to the URL (which starts the search); unchanged ones search again. */
  function handleSearch(next: Filters): void {
    const params = filtersToParams(next);
    if (params.toString() === paramsKey) {
      retry();
    } else {
      setSearchParams(params);
    }
  }

  function handleReset(): void {
    if (paramsKey !== '') {
      setSearchParams(new URLSearchParams());
    }
  }

  return (
    <section aria-labelledby="events-heading">
      <h1 id="events-heading" className="text-3xl font-bold">
        Upcoming events
      </h1>
      <p className="mt-2 text-ink-600">Find concerts, conferences, sports and theatre near you.</p>
      <div className="mt-6">
        <SearchFilters initial={filters} onSearch={handleSearch} onReset={handleReset} />
      </div>
      <div className="mt-8">
        {state.status === 'loading' && (
          <div className="flex justify-center py-16">
            <Spinner label="Loading events" className="size-8 text-brand-600" />
          </div>
        )}
        {state.status === 'error' && (
          <Alert tone="error" title="Could not load events">
            <p>{state.message}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={retry}>
              Retry
            </Button>
          </Alert>
        )}
        {state.status === 'success' && <Results events={state.events} hasFilters={hasFilters} />}
      </div>
    </section>
  );
}

/** The result count and grid, or the empty state. */
function Results({ events, hasFilters }: { events: Event[]; hasFilters: boolean }): ReactElement {
  if (events.length === 0) {
    return (
      <div className="card py-12 text-center">
        <p className="font-display text-lg font-bold text-ink-900">
          {hasFilters ? 'No events match your filters' : 'No upcoming events'}
        </p>
        <p className="mt-1 text-sm text-ink-600">
          {hasFilters
            ? 'Try different filters, or reset them to see every upcoming event.'
            : 'New events are added regularly. Check back soon.'}
        </p>
      </div>
    );
  }
  return (
    <>
      <p className="mb-4 text-sm text-ink-600">
        {events.length === 1 ? '1 event' : `${String(events.length)} events`}
      </p>
      <ul aria-label="Events" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((event) => (
          <li key={event.id} className="flex">
            <div className="w-full">
              <EventCard event={event} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
