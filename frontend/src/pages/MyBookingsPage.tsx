import { useCallback, useState } from 'react';
import type { ReactElement, Ref } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api/apiContext';
import type { Booking, MyBooking } from '../api/types';
import { BookingCard } from '../components/bookings/BookingCard';
import { CancelBookingDialog } from '../components/bookings/CancelBookingDialog';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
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
      <div className="bg-night-gradient relative overflow-hidden rounded-3xl px-5 py-8 text-white shadow-lifted sm:px-8 sm:py-10">
        <StubArt />
        <div className="relative">
          <p className="text-xs font-bold tracking-[0.2em] text-highlight uppercase">
            Your tickets
          </p>
          <h1 id="bookings-heading" className="mt-2 text-4xl font-bold text-white sm:text-5xl">
            My bookings
          </h1>
          <p className="mt-3 text-night-200">Your tickets, newest first.</p>
        </div>
      </div>
      <div className="mt-8">
        {state.status === 'loading' && (
          <LoadingSkeleton label="Loading bookings" layout="booking-list" />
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
      <EmptyState
        art="tickets"
        title="You have no bookings yet"
        description="Find an event you like and book your seats."
      >
        <Link
          to="/events"
          className="focus-ring bg-brand-gradient inline-flex h-11 items-center rounded-xl px-5 text-sm font-semibold text-white shadow-glow-brand hover:brightness-110"
        >
          Browse events
        </Link>
      </EmptyState>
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

/** Two tilted ticket stubs at the right of the header; decorative, hidden on phones. */
function StubArt(): ReactElement {
  return (
    <svg
      className="pointer-events-none absolute top-1/2 right-6 hidden h-32 w-56 -translate-y-1/2 sm:block"
      viewBox="0 0 224 128"
      fill="none"
      aria-hidden="true"
    >
      <g transform="rotate(-12 112 64)">
        <path
          d="M40 30h120a8 8 0 0 1 8 8v12a12 12 0 0 0 0 24v12a8 8 0 0 1-8 8H40a8 8 0 0 1-8-8V74a12 12 0 0 0 0-24V38a8 8 0 0 1 8-8Z"
          fill="#7c3aed"
          opacity="0.7"
        />
      </g>
      <g transform="rotate(8 112 64)">
        <path
          d="M60 36h120a8 8 0 0 1 8 8v12a12 12 0 0 0 0 24v12a8 8 0 0 1-8 8H60a8 8 0 0 1-8-8V80a12 12 0 0 0 0-24V44a8 8 0 0 1 8-8Z"
          fill="#e11d48"
        />
        <path
          d="M150 40v56"
          stroke="#fff"
          strokeOpacity="0.6"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <rect x="66" y="54" width="52" height="8" rx="4" fill="#fff" fillOpacity="0.9" />
        <rect x="66" y="70" width="32" height="7" rx="3.5" fill="#fbbf24" />
      </g>
      <path d="m24 20 2.2 4.5 5 .7-3.6 3.5.8 5-4.4-2.3-4.4 2.3.8-5-3.6-3.5 5-.7Z" fill="#fbbf24" />
    </svg>
  );
}
