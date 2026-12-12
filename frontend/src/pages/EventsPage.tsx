import { useCallback, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ApiError } from '../api/apiError';
import type { Booking, Event } from '../api/types';
import { BookTicketsDialog } from '../components/events/BookTicketsDialog';
import { EventCard } from '../components/events/EventCard';
import { SearchFilters } from '../components/events/SearchFilters';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { Toast } from '../components/ui/Toast';
import { useEventSearch } from '../hooks/useEventSearch';
import type { EventSearchState } from '../hooks/useEventSearch';
import { useNow } from '../hooks/useNow';
import { splitApiError } from '../lib/fieldErrors';
import { formatPrice } from '../lib/money';
import {
  FILTER_FIELDS,
  filtersFromParams,
  filtersToParams,
  toApiQuery,
  validateFilters,
} from '../lib/searchQuery';
import type { FilterErrors, SearchFilters as Filters } from '../lib/searchQuery';

const NO_ERRORS: FilterErrors = {};

/**
 * The upcoming events dashboard: reads the filters from the URL, checks them, loads the
 * matching events and shows them as a responsive grid of cards, with loading, empty and error
 * states. Invalid filters in the URL are shown on the form and nothing is requested.
 *
 * @returns The page.
 */
export function EventsPage(): ReactElement {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsKey = searchParams.toString();
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(paramsKey)), [paramsKey]);
  const urlErrors = useMemo(() => validateFilters(filters), [filters]);
  const urlValid = Object.keys(urlErrors).length === 0;
  const query = useMemo(() => (urlValid ? toApiQuery(filters) : null), [filters, urlValid]);
  const hasFilters = filtersToParams(filters).size > 0;
  const { state, retry, refresh } = useEventSearch(query);
  const now = useNow();
  const [bookingEvent, setBookingEvent] = useState<Event | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  /** After a booking: close the dialog, confirm it, and reload the seat counts in place. */
  function handleBooked(event: Event, booking: Booking): void {
    setBookingEvent(null);
    setToast(bookedMessage(event, booking));
    refresh();
  }
  const serverErrors = state.status === 'error' ? filterErrorsFrom(state.error) : null;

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
        <SearchFilters
          initial={filters}
          errors={urlValid ? (serverErrors?.fieldErrors ?? NO_ERRORS) : urlErrors}
          onSearch={handleSearch}
          onReset={handleReset}
        />
      </div>
      <div className="mt-8">
        {state.status === 'idle' && (
          <div className="card py-12 text-center text-ink-700">
            Fix the highlighted filters to see events.
          </div>
        )}
        {state.status === 'loading' && (
          <div className="flex justify-center py-16">
            <Spinner label="Loading events" className="size-8 text-brand-600" />
          </div>
        )}
        {state.status === 'error' && serverErrors !== null && (
          <SearchError
            invalidFilters={serverErrors.invalidFilters}
            message={serverErrors.message}
            onRetry={retry}
          />
        )}
        {state.status === 'success' && (
          <Results
            events={state.events}
            hasFilters={hasFilters}
            now={now}
            onBook={setBookingEvent}
          />
        )}
      </div>
      {bookingEvent !== null && (
        <BookTicketsDialog
          event={latestVersion(bookingEvent, state)}
          onClose={() => {
            setBookingEvent(null);
          }}
          onBooked={(booking) => {
            handleBooked(bookingEvent, booking);
          }}
          onFailed={refresh}
        />
      )}
      <Toast message={toast} onDismiss={dismissToast} />
    </section>
  );
}

/** The event as in the latest results (new seat count after a reload), else as it was opened. */
function latestVersion(event: Event, state: EventSearchState): Event {
  if (state.status !== 'success') {
    return event;
  }
  return state.events.find((candidate) => candidate.id === event.id) ?? event;
}

/** The toast after a booking, e.g. "Booked 2 tickets for Rock Night. Total ₹998.00." */
function bookedMessage(event: Event, booking: Booking): string {
  const tickets = booking.tickets === 1 ? '1 ticket' : `${String(booking.tickets)} tickets`;
  return `Booked ${tickets} for ${event.name}. Total ${formatPrice(booking.totalPrice)}.`;
}

/** A failed search, split into errors for the filter fields and the alert text. */
interface FilterErrorView {
  fieldErrors: FilterErrors;
  /** True for VALIDATION_ERROR: the filters must change, so Retry is not offered. */
  invalidFilters: boolean;
  message: string | null;
}

function filterErrorsFrom(error: ApiError): FilterErrorView {
  if (error.code !== 'VALIDATION_ERROR') {
    return { fieldErrors: NO_ERRORS, invalidFilters: false, message: error.message };
  }
  const split = splitApiError(error, FILTER_FIELDS);
  return { fieldErrors: split.fieldErrors, invalidFilters: true, message: split.formError };
}

/** The alert for a failed search: Retry for other failures, a hint for invalid filters. */
function SearchError({
  invalidFilters,
  message,
  onRetry,
}: {
  invalidFilters: boolean;
  message: string | null;
  onRetry: () => void;
}): ReactElement {
  if (invalidFilters) {
    return (
      <Alert tone="error" title="Could not search">
        {message ?? 'Some filters are not valid. Fix the highlighted fields.'}
      </Alert>
    );
  }
  return (
    <Alert tone="error" title="Could not load events">
      <p>{message}</p>
      <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
        Retry
      </Button>
    </Alert>
  );
}

/** The result count and grid, or the empty state. */
function Results({
  events,
  hasFilters,
  now,
  onBook,
}: {
  events: Event[];
  hasFilters: boolean;
  now: Date;
  onBook: (event: Event) => void;
}): ReactElement {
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
          <li key={event.id}>
            <EventCard event={event} now={now} onBook={onBook} />
          </li>
        ))}
      </ul>
    </>
  );
}
