import { useId, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { useApi } from '../../api/apiContext';
import { toApiError } from '../../api/apiError';
import type { ApiError } from '../../api/apiError';
import type { Booking, Event } from '../../api/types';
import { parseTicketCount, seatsLeftText } from '../../lib/bookingRules';
import { cx } from '../../lib/cx';
import { formatEventDate } from '../../lib/dates';
import { formatPrice, totalPrice } from '../../lib/money';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

/** Props of BookTicketsDialog. */
export interface BookTicketsDialogProps {
  event: Event;
  onClose: () => void;
  /** Called with the new booking after the API confirmed it. */
  onBooked: (booking: Booking) => void;
  /** Called after the API refused the booking, so the page can reload the seat counts. */
  onFailed: () => void;
}

/** Errors after which this event cannot be booked at all. */
const FINAL_ERRORS = new Set(['EVENT_ALREADY_STARTED', 'NOT_FOUND']);

/**
 * The booking dialog: event summary, a ticket count picker (minus, number, plus) bounded 1 to
 * the seats left, the live total and Confirm, which books through the API. Confirm is disabled
 * while the count is invalid or a booking is being sent. A refused booking is explained in an
 * alert inside the dialog; after EVENT_ALREADY_STARTED or NOT_FOUND only closing is possible.
 * The event may change while open (new seat count after a reload).
 *
 * @param props - The event, and the close, success and failure handlers.
 * @returns The dialog.
 */
export function BookTicketsDialog({
  event,
  onClose,
  onBooked,
  onFailed,
}: BookTicketsDialogProps): ReactElement {
  const api = useApi();
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('1');
  const count = parseTicketCount(text, event.seatsAvailable);
  const tickets = count.valid ? count.tickets : null;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const closedForBooking = error !== null && FINAL_ERRORS.has(error.code);
  const locked = pending || closedForBooking;

  async function confirm(): Promise<void> {
    if (locked || tickets === null) {
      return;
    }
    setError(null);
    setPending(true);
    try {
      onBooked(await api.bookings.book(event.id, tickets));
    } catch (failure) {
      setError(toApiError(failure));
      setPending(false);
      onFailed();
    }
  }

  /** Steps the count; an invalid entry starts again from 1. */
  function step(delta: 1 | -1): void {
    const next = (tickets ?? 1) + delta;
    setText(String(Math.min(Math.max(next, 1), event.seatsAvailable)));
  }

  return (
    <Modal title="Book tickets" onClose={onClose} initialFocus={inputRef}>
      <div className="rounded-xl bg-ink-50 p-4">
        <p className="font-display text-lg font-bold text-ink-950 break-words">{event.name}</p>
        <p className="mt-1 text-sm text-ink-600 break-words">{event.venue}</p>
        <p className="text-sm text-ink-600">
          <time dateTime={event.dateTime}>{formatEventDate(event.dateTime)}</time>
        </p>
        <div className="mt-3 flex justify-between text-sm">
          <span className="tabular font-medium text-ink-800">
            {formatPrice(event.ticketPrice)} per ticket
          </span>
          <span className="tabular text-ink-600">{seatsLeftText(event.seatsAvailable)}</span>
        </div>
      </div>

      <label htmlFor={fieldId} className="mt-5 block text-sm font-medium text-ink-800">
        Tickets
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <StepButton
          label="Remove a ticket"
          disabled={locked || (tickets !== null && tickets <= 1)}
          onClick={() => {
            step(-1);
          }}
        >
          −
        </StepButton>
        <input
          ref={inputRef}
          id={fieldId}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          disabled={locked}
          aria-invalid={count.valid ? undefined : true}
          aria-describedby={count.valid ? undefined : errorId}
          onChange={(change) => {
            setText(change.target.value);
          }}
          className={cx(
            'focus-ring tabular h-10 w-20 rounded-xl border bg-white px-3 text-center text-base text-ink-900 shadow-sm',
            count.valid ? 'border-ink-300' : 'border-danger-500',
          )}
        />
        <StepButton
          label="Add a ticket"
          disabled={locked || (tickets !== null && tickets >= event.seatsAvailable)}
          onClick={() => {
            step(1);
          }}
        >
          +
        </StepButton>
      </div>
      {!count.valid && (
        <p id={errorId} className="mt-1.5 text-sm text-danger-700">
          {count.error}
        </p>
      )}

      <div className="mt-5 flex items-baseline justify-between border-t border-ink-100 pt-4">
        <span className="text-sm font-medium text-ink-700">Total</span>
        <output aria-label="Total" className="tabular font-display text-2xl font-bold text-ink-950">
          {tickets === null ? '—' : formatPrice(totalPrice(event.ticketPrice, tickets))}
        </output>
      </div>

      {error !== null && (
        <Alert tone="error" className="mt-5">
          {error.message}
        </Alert>
      )}

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={tickets === null || closedForBooking}
          loading={pending}
          onClick={() => {
            void confirm();
          }}
        >
          {pending ? 'Booking…' : 'Confirm booking'}
        </Button>
      </div>
    </Modal>
  );
}

/** A square − or + button for the ticket picker. */
function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}): ReactElement {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="focus-ring inline-flex size-10 items-center justify-center rounded-xl border border-ink-300 bg-white text-lg font-semibold text-ink-800 shadow-sm hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
