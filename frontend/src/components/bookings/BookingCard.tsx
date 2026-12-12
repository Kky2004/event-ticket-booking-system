import { useId } from 'react';
import type { ReactElement, Ref } from 'react';
import type { BookingStatus, MyBooking } from '../../api/types';
import { canCancel } from '../../lib/bookingRules';
import { cx } from '../../lib/cx';
import { formatEventDate } from '../../lib/dates';
import { formatPrice } from '../../lib/money';
import { CATEGORY_STYLES } from '../events/categoryStyles';
import { Button } from '../ui/Button';
import { DateBadge } from '../ui/DateBadge';

const STATUS_STYLES: Record<BookingStatus, { label: string; className: string; dot: string }> = {
  CONFIRMED: {
    label: 'Confirmed',
    className: 'bg-success-50 text-success-700 ring-success-100',
    dot: 'bg-success-700',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-ink-100 text-ink-700 ring-ink-200',
    dot: 'bg-ink-500',
  },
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
 * One booking on My Bookings, drawn as a ticket: a category-coloured stub with the date badge
 * and category, the details (status, when booked, event name, venue and start), a perforation
 * (decorative), then tickets, total and the action. A confirmed booking whose event has not
 * started offers "Cancel booking"; otherwise the card says why not ("Cancelled on ..." or
 * "Event started"). API text is rendered as plain text only.
 *
 * @param props - The booking, the current time, the Cancel handler and an optional title ref.
 * @returns The card.
 */
export function BookingCard({ booking, now, onCancel, titleRef }: BookingCardProps): ReactElement {
  const titleId = useId();
  const status = STATUS_STYLES[booking.status];
  const category = CATEGORY_STYLES[booking.event.category];
  const tickets = booking.tickets === 1 ? '1 ticket' : `${String(booking.tickets)} tickets`;
  const cancelled = booking.status === 'CANCELLED';

  return (
    <article
      aria-labelledby={titleId}
      className={cx(
        'flex flex-col overflow-hidden rounded-3xl border border-ink-200/80 bg-white shadow-soft sm:flex-row',
      )}
    >
      <div
        className={cx(
          'flex items-center gap-3 px-5 py-3 text-white sm:w-28 sm:flex-col sm:justify-center sm:gap-2 sm:px-3 sm:py-5',
          category.header,
          cancelled && 'grayscale',
        )}
      >
        <DateBadge dateTime={booking.event.dateTime} onColor />
        <span className="text-xs font-semibold tracking-wide">{category.label}</span>
      </div>
      <div className="min-w-0 flex-1 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cx(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1',
              status.className,
            )}
          >
            <span className={cx('size-1.5 rounded-full', status.dot)} aria-hidden="true" />
            {status.label}
          </span>
          <span className="text-xs text-ink-600">Booked {formatEventDate(booking.bookedAt)}</span>
        </div>
        <h2
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
          className={cx(
            'mt-2 rounded text-xl font-bold break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
            cancelled && 'text-ink-600 line-through decoration-ink-300 decoration-2',
          )}
        >
          {booking.event.name}
        </h2>
        <p className="mt-1 text-sm text-ink-600 break-words">{booking.event.venue}</p>
        <p className="text-sm text-ink-600">
          <time dateTime={booking.event.dateTime}>{formatEventDate(booking.event.dateTime)}</time>
        </p>
      </div>
      <Perforation />
      <div className="flex items-center justify-between gap-4 p-5 sm:w-56 sm:flex-col sm:items-end sm:justify-center sm:text-right">
        <div>
          <p className="text-sm font-medium text-ink-600">{tickets}</p>
          <p className="font-display text-2xl font-bold text-ink-950">
            <span className="tabular">{formatPrice(booking.totalPrice)}</span>
          </p>
        </div>
        {canCancel(booking, now) ? (
          <Button
            variant="danger-outline"
            size="sm"
            aria-describedby={titleId}
            onClick={() => {
              onCancel?.(booking);
            }}
          >
            Cancel booking
          </Button>
        ) : (
          <p className="max-w-[12rem] text-sm text-ink-600">{whyNotCancellable(booking)}</p>
        )}
      </div>
    </article>
  );
}

/**
 * The tear line between the details and the stub: dashed, with a notch cut at each end
 * (circles in the page colour). Horizontal on phones, vertical from sm. Decorative.
 */
function Perforation(): ReactElement {
  const notch = 'absolute size-7 rounded-full border border-ink-200 bg-ink-50';
  return (
    <div
      className="relative mx-5 border-t-2 border-dashed border-ink-200 sm:mx-0 sm:border-t-0 sm:border-l-2"
      aria-hidden="true"
    >
      <span
        className={cx(
          notch,
          'top-1/2 -left-[2.125rem] -translate-y-1/2 sm:-top-3.5 sm:left-1/2 sm:-translate-x-1/2 sm:translate-y-0',
        )}
      />
      <span
        className={cx(
          notch,
          'top-1/2 -right-[2.125rem] -translate-y-1/2 sm:top-auto sm:right-auto sm:-bottom-3.5 sm:left-1/2 sm:-translate-x-1/2 sm:translate-y-0',
        )}
      />
    </div>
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
