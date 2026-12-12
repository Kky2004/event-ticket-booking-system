import { useCallback, useState } from 'react';
import type { ReactElement, Ref } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api/apiContext';
import type { Booking, MyBooking } from '../api/types';
import { BookingCard } from '../components/bookings/BookingCard';
import { CancelBookingDialog } from '../components/bookings/CancelBookingDialog';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { Toast } from '../components/ui/Toast';
import { useLatestRequest } from '../hooks/useLatestRequest';
import { useFocusRequest } from '../hooks/useFocusRequest';
import { useNow } from '../hooks/useNow';

/** What a cancellation changed on a booking, applied before the reloaded list arrives. */
type BookingUpdate = Pick<MyBooking, 'status' | 'cancelledAt'>;

/**
 * The signed-in user's bookings, newest first (the API's order), with loading, empty and error
 * states, and cancelling through a confirm dialog. After a cancellation the row is updated
 * from the API's answer at once, focus moves to its title (its Cancel button is gone) and the
 * list is reloaded in place.
 *
 * @returns The page.
 */
export function MyBookingsPage(): ReactElement {
  const api = useApi();
  const loadBookings = useCallback(() => api.bookings.listMine(), [api]);
  const { state, retry, refresh } = useLatestRequest<MyBooking[]>(loadBookings);
  const now = useNow();
  const [updates, setUpdates] = useState<Record<string, BookingUpdate>>({});
  const [cancelling, setCancelling] = useState<MyBooking | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  /** The booking whose title receives focus after it was cancelled. */
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const { ref: titleRef, requestFocus: focusTitle } = useFocusRequest<HTMLHeadingElement>();
  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  function handleCancelled(booking: MyBooking, result: Booking): void {
    setCancelling(null);
    setUpdates((current) => ({
      ...current,
      [result.id]: { status: result.status, cancelledAt: result.cancelledAt },
    }));
    const tickets = booking.tickets === 1 ? '1 ticket' : `${String(booking.tickets)} tickets`;
    setToast(`Cancelled ${tickets} for ${booking.event.name}.`);
    setFocusedId(result.id);
    focusTitle();
    refresh();
  }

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
        {state.status === 'success' && (
          <BookingList
            bookings={state.data.map((booking) => ({ ...booking, ...updates[booking.id] }))}
            now={now}
            onCancel={setCancelling}
            focusedId={focusedId}
            focusRef={titleRef}
          />
        )}
      </div>
      {cancelling !== null && (
        <CancelBookingDialog
          booking={cancelling}
          onClose={() => {
            setCancelling(null);
          }}
          onCancelled={(result) => {
            handleCancelled(cancelling, result);
          }}
          onFailed={refresh}
        />
      )}
      <Toast message={toast} onDismiss={dismissToast} />
    </section>
  );
}

/** The list of booking cards, or the empty state. */
function BookingList({
  bookings,
  now,
  onCancel,
  focusedId,
  focusRef,
}: {
  bookings: MyBooking[];
  now: Date;
  onCancel: (booking: MyBooking) => void;
  focusedId: string | null;
  focusRef: Ref<HTMLHeadingElement>;
}): ReactElement {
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
          <BookingCard
            booking={booking}
            now={now}
            onCancel={onCancel}
            titleRef={booking.id === focusedId ? focusRef : undefined}
          />
        </li>
      ))}
    </ul>
  );
}
