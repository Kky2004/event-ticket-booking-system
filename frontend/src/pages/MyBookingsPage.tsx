import { useCallback } from 'react';
import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api/apiContext';
import type { MyBooking } from '../api/types';
import { BookingCard } from '../components/bookings/BookingCard';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { useLatestRequest } from '../hooks/useLatestRequest';
import { useNow } from '../hooks/useNow';

/**
 * The signed-in user's bookings, newest first (the API's order), with loading, empty and error
 * states.
 *
 * @returns The page.
 */
export function MyBookingsPage(): ReactElement {
  const api = useApi();
  const loadBookings = useCallback(() => api.bookings.listMine(), [api]);
  const { state, retry } = useLatestRequest<MyBooking[]>(loadBookings);
  const now = useNow();

  return (
    <section aria-labelledby="bookings-heading">
      <h1 id="bookings-heading" className="text-3xl font-bold">
        My bookings
      </h1>
      <p className="mt-2 text-ink-600">Your tickets, newest first.</p>
      <div className="mt-8">
        {state.status === 'loading' && (
          <div className="flex justify-center py-16">
            <Spinner label="Loading bookings" className="size-8 text-brand-600" />
          </div>
        )}
        {state.status === 'error' && (
          <Alert tone="error" title="Could not load your bookings">
            <p>{state.error.message}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={retry}>
              Retry
            </Button>
          </Alert>
        )}
        {state.status === 'success' && <BookingList bookings={state.data} now={now} />}
      </div>
    </section>
  );
}

/** The list of booking cards, or the empty state. */
function BookingList({ bookings, now }: { bookings: MyBooking[]; now: Date }): ReactElement {
  if (bookings.length === 0) {
    return (
      <div className="card py-12 text-center">
        <p className="font-display text-lg font-bold text-ink-900">You have no bookings yet</p>
        <p className="mt-1 text-sm text-ink-600">Find an event you like and book your seats.</p>
        <Link
          to="/events"
          className="focus-ring mt-5 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
        >
          Browse events
        </Link>
      </div>
    );
  }
  return (
    <ul aria-label="Bookings" className="space-y-4">
      {bookings.map((booking) => (
        <li key={booking.id}>
          <BookingCard booking={booking} now={now} />
        </li>
      ))}
    </ul>
  );
}
