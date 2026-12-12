import { useId } from 'react';
import type { ReactElement, Ref } from 'react';
import type { BookingStatus, MyBooking } from '../../api/types';
import { canCancel } from '../../lib/bookingRules';
import { cx } from '../../lib/cx';
import { formatEventDate } from '../../lib/dates';
import { formatPrice } from '../../lib/money';
import { CATEGORY_STYLES } from '../events/categoryStyles';
import { Button } from '../ui/Button';

const STATUS_STYLES: Record<BookingStatus, { label: string; className: string }> = {
  CONFIRMED: { label: 'Confirmed', className: 'bg-success-50 text-success-700' },
  CANCELLED: { label: 'Cancelled', className: 'bg-ink-100 text-ink-600' },
};

/** Props of BookingCard. */
export interface BookingCardProps {
  booking: MyBooking;
  /** The current time, used to tell whether the event has started (from useNow). */
  now: Date;
  /** Called by the Cancel button. */
  onCancel?: (booking: MyBooking) => void;
  /** Ref to the title (focusable by script, tabindex -1), e.g. to focus it after a cancel. */
  titleRef?: Ref<HTMLHeadingElement>;
}

/**
 * One booking on My Bookings: event name, venue and start, tickets, total, when it was booked
 * and its status. A confirmed booking whose event has not started offers "Cancel booking";
 * otherwise the card says why not ("Cancelled on ..." or "Event started"). API text is
 * rendered as plain text only.
 *
 * @param props - The booking, the current time, the Cancel handler and an optional title ref.
 * @returns The card.
 */
export function BookingCard({ booking, now, onCancel, titleRef }: BookingCardProps): ReactElement {
  const titleId = useId();
  const status = STATUS_STYLES[booking.status];
  const category = CATEGORY_STYLES[booking.event.category];
  const tickets = booking.tickets === 1 ? '1 ticket' : `${String(booking.tickets)} tickets`;

  return (
    <article
      aria-labelledby={titleId}
      className={cx(
        'flex overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card',
        booking.status === 'CANCELLED' && 'opacity-80',
      )}
    >
      <div className={cx('w-1.5 shrink-0', category.stripe)} aria-hidden="true" />
      <div className="flex flex-1 flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', status.className)}
            >
              {status.label}
            </span>
            <span className="text-xs text-ink-500">Booked {formatEventDate(booking.bookedAt)}</span>
          </div>
          <h2
            id={titleId}
            ref={titleRef}
            tabIndex={-1}
            className="mt-2 rounded text-lg font-bold break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            {booking.event.name}
          </h2>
          <p className="mt-1 text-sm text-ink-600 break-words">{booking.event.venue}</p>
          <p className="text-sm text-ink-600">
            <time dateTime={booking.event.dateTime}>{formatEventDate(booking.event.dateTime)}</time>
          </p>
        </div>
        <div className="flex shrink-0 items-end justify-between gap-6 sm:flex-col sm:items-end">
          <div className="text-left sm:text-right">
            <p className="text-sm text-ink-600">{tickets}</p>
            <p className="font-display text-xl font-bold text-ink-950">
              <span className="tabular">{formatPrice(booking.totalPrice)}</span>
            </p>
          </div>
          {canCancel(booking, now) ? (
            <Button
              variant="secondary"
              size="sm"
              aria-describedby={titleId}
              onClick={() => {
                onCancel?.(booking);
              }}
            >
              Cancel booking
            </Button>
          ) : (
            <p className="text-sm text-ink-500">{whyNotCancellable(booking)}</p>
          )}
        </div>
      </div>
    </article>
  );
}

/** Why a booking offers no Cancel button: it is cancelled already, or its event has started. */
function whyNotCancellable(booking: MyBooking): string {
  if (booking.status === 'CANCELLED') {
    return booking.cancelledAt === null
      ? 'Cancelled'
      : `Cancelled on ${formatEventDate(booking.cancelledAt)}`;
  }
  return 'Event started';
}
