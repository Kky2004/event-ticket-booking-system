import { useId } from 'react';
import type { ReactElement } from 'react';
import type { Event } from '../../api/types';
import { formatEventDate } from '../../lib/dates';
import { bookBlockReason } from '../../lib/eventRules';
import type { BookBlockReason } from '../../lib/eventRules';
import { cx } from '../../lib/cx';
import { formatPrice } from '../../lib/money';
import { Button } from '../ui/Button';
import { CATEGORY_STYLES } from './categoryStyles';

/** Below this many seats the card says "Only N left". */
export const LOW_SEATS_THRESHOLD = 10;

/** Props of EventCard. */
export interface EventCardProps {
  event: Event;
  /** The current time, used to tell whether the event has started (from useNow). */
  now: Date;
  /** Called by the Book button when the event can be booked. */
  onBook?: ((event: Event) => void) | undefined;
}

const BUTTON_LABELS: Record<BookBlockReason | 'OPEN', string> = {
  OPEN: 'Book',
  SOLD_OUT: 'Sold out',
  STARTED: 'Event started',
};

/**
 * One event on the dashboard: category stripe and badge, name, venue, local date and time,
 * price, seats left and a Book button. The button is disabled with "Event started" once the
 * event has started and "Sold out" at 0 seats (started wins). API text is rendered as plain
 * text only.
 *
 * @param props - The event, the current time and the Book handler.
 * @returns The card.
 */
export function EventCard({ event, now, onBook }: EventCardProps): ReactElement {
  const titleId = useId();
  const blockReason = bookBlockReason(event, now);
  const style = CATEGORY_STYLES[event.category];

  return (
    <article
      aria-labelledby={titleId}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card transition motion-safe:hover:-translate-y-0.5 hover:shadow-card-hover"
    >
      <div className={cx('h-1.5', style.stripe)} aria-hidden="true" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', style.badge)}>
            {style.label}
          </span>
          <SeatsLeft seats={event.seatsAvailable} />
        </div>
        <h3 id={titleId} className="mt-3 text-lg font-bold break-words">
          {event.name}
        </h3>
        <p className="mt-1 text-sm text-ink-600 break-words">{event.venue}</p>
        <p className="mt-1 text-sm text-ink-600">
          <time dateTime={event.dateTime}>{formatEventDate(event.dateTime)}</time>
        </p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <p className="font-display text-xl font-bold text-ink-950">
            <span className="tabular">{formatPrice(event.ticketPrice)}</span>
          </p>
          <Button
            size="sm"
            variant={blockReason === null ? 'primary' : 'secondary'}
            disabled={blockReason !== null}
            aria-describedby={titleId}
            onClick={() => {
              onBook?.(event);
            }}
          >
            {BUTTON_LABELS[blockReason ?? 'OPEN']}
          </Button>
        </div>
      </div>
    </article>
  );
}

/** "N seats left", or "Only N left" when few are left; nothing at 0 (the button says so). */
function SeatsLeft({ seats }: { seats: number }): ReactElement | null {
  if (seats === 0) {
    return null;
  }
  if (seats < LOW_SEATS_THRESHOLD) {
    return <span className="tabular text-xs font-semibold text-accent-700">Only {seats} left</span>;
  }
  return <span className="tabular text-xs text-ink-500">{seats} seats left</span>;
}
