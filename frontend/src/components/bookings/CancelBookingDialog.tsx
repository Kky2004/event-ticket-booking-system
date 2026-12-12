import { useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { useApi } from '../../api/apiContext';
import { toApiError } from '../../api/apiError';
import type { ApiError } from '../../api/apiError';
import type { Booking, MyBooking } from '../../api/types';
import { formatPrice } from '../../lib/money';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

/** Props of CancelBookingDialog. */
export interface CancelBookingDialogProps {
  booking: MyBooking;
  onClose: () => void;
  /** Called with the cancelled booking after the API confirmed it. */
  onCancelled: (booking: Booking) => void;
  /** Called after the API refused, so the page can reload the list. */
  onFailed: () => void;
}

/** Refusals that trying again cannot fix. */
const FINAL_ERRORS = new Set([
  'BOOKING_ALREADY_CANCELLED',
  'EVENT_ALREADY_STARTED',
  'NOT_BOOKING_OWNER',
  'NOT_FOUND',
]);

/**
 * Asks to confirm a cancellation, naming the event, the tickets and the total, and cancels
 * through the API. Focus starts on "Keep booking", the safe choice. A refusal is explained in
 * the dialog; only network-type failures can be retried.
 *
 * @param props - The booking and the close, success and failure handlers.
 * @returns The dialog.
 */
export function CancelBookingDialog({
  booking,
  onClose,
  onCancelled,
  onFailed,
}: CancelBookingDialogProps): ReactElement {
  const api = useApi();
  const keepRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const finalError = error !== null && FINAL_ERRORS.has(error.code);
  const tickets = booking.tickets === 1 ? '1 ticket' : `${String(booking.tickets)} tickets`;

  async function confirm(): Promise<void> {
    if (pending || finalError) {
      return;
    }
    setError(null);
    setPending(true);
    try {
      onCancelled(await api.bookings.cancel(booking.id));
    } catch (failure) {
      setError(toApiError(failure));
      setPending(false);
      onFailed();
    }
  }

  return (
    <Modal title="Cancel booking" onClose={onClose} initialFocus={keepRef}>
      <div className="flex gap-4">
        <span
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-danger-50 text-danger-700 ring-1 ring-danger-100"
          aria-hidden="true"
        >
          <svg
            className="size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 8v5m0 3.5h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          </svg>
        </span>
        <p className="text-ink-700">
          Cancel {tickets} for{' '}
          <span className="font-semibold break-words">{booking.event.name}</span> (
          <span className="tabular">{formatPrice(booking.totalPrice)}</span>)? The seats go back on
          sale.
        </p>
      </div>
      {error !== null && (
        <Alert tone="error" className="mt-4">
          {error.message}
        </Alert>
      )}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button ref={keepRef} variant="secondary" onClick={onClose}>
          Keep booking
        </Button>
        <Button
          variant="danger"
          disabled={finalError}
          loading={pending}
          onClick={() => {
            void confirm();
          }}
        >
          {pending ? 'Cancelling…' : 'Yes, cancel'}
        </Button>
      </div>
    </Modal>
  );
}
