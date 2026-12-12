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

const badgeMonth = new Intl.DateTimeFormat('en-IN', { month: 'short' });
const badgeDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric' });

/**
 * One event on the dashboard: a category gradient header with the category, a large date badge
 * and an "Only N left" or "Sold out" ribbon; then name, venue, local date and time, seats left,
 * the price as a pill and a Book button. The button is disabled with "Event started" once the
 * event has started and "Sold out" at 0 seats (started wins). The date badge repeats the date
 * shown as text, so it is hidden from screen readers; the ribbons are real text. API text is
 * rendered as plain text only.
 *
 * @param props - The event, the current time and the Book handler.
 * @returns The card.
 */
export function EventCard({ event, now, onBook }: EventCardProps): ReactElement {
  const titleId = useId();
  const blockReason = bookBlockReason(event, now);
  const style = CATEGORY_STYLES[event.category];
  const date = new Date(event.dateTime);

  return (
    <article
      aria-labelledby={titleId}
      className="hover-lift group relative flex h-full flex-col overflow-hidden rounded-3xl border border-ink-200/80 bg-white shadow-soft"
    >
      <div
        className={cx(
          'relative h-28 px-5 pt-4 text-white',
          style.header,
          blockReason !== null && 'saturate-50',
        )}
      >
        <HeaderPattern />
        <span className="relative rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide ring-1 ring-white/25 backdrop-blur-sm">
          {style.label}
        </span>
        <Ribbon seats={event.seatsAvailable} soldOut={blockReason === 'SOLD_OUT'} />
        <div
          className="absolute -bottom-7 left-5 flex w-16 flex-col items-center rounded-2xl bg-white py-2 text-center shadow-lifted ring-1 ring-ink-200/70"
          aria-hidden="true"
        >
          <span className="text-[0.7rem] font-bold tracking-widest text-action-700 uppercase">
            {badgeMonth.format(date)}
          </span>
          <span className="font-display text-2xl leading-none font-bold text-ink-950">
            {badgeDay.format(date)}
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col px-5 pt-10 pb-5">
        <h3 id={titleId} className="text-xl leading-snug font-bold break-words">
          {event.name}
        </h3>
        <p className="mt-2 flex items-start gap-2 text-sm text-ink-600">
          <PinIcon />
          <span className="min-w-0 break-words">{event.venue}</span>
        </p>
        <p className="mt-1 flex items-start gap-2 text-sm text-ink-600">
          <ClockIcon />
          <time dateTime={event.dateTime}>{formatEventDate(event.dateTime)}</time>
        </p>
        <SeatsLeft seats={event.seatsAvailable} />
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-dashed border-ink-200 pt-4">
          <p className="rounded-full bg-brand-50 px-3.5 py-1.5 font-display text-lg font-bold text-brand-800 ring-1 ring-brand-100">
            <span className="tabular">{formatPrice(event.ticketPrice)}</span>
          </p>
          <Button
            size="sm"
            variant={blockReason === null ? 'action' : 'secondary'}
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

/**
 * The header ribbon: "Sold out" (only when sold out and not started, so it never contradicts
 * "Event started") or "Only N left" when few are left; real text, never aria-hidden.
 */
function Ribbon({ seats, soldOut }: { seats: number; soldOut: boolean }): ReactElement | null {
  if (soldOut) {
    return (
      <span className="absolute top-4 right-0 rounded-l-full bg-ink-950 py-1 pr-4 pl-3 text-xs font-bold tracking-wide text-white uppercase shadow-lifted">
        Sold out
      </span>
    );
  }
  if (seats > 0 && seats < LOW_SEATS_THRESHOLD) {
    return (
      <span className="tabular absolute top-4 right-0 rounded-l-full bg-action-600 py-1 pr-4 pl-3 text-xs font-bold text-white shadow-glow-action">
        Only {seats} left
      </span>
    );
  }
  return null;
}

/** "N seats left" under the date, when there are plenty (the ribbon covers the other cases). */
function SeatsLeft({ seats }: { seats: number }): ReactElement | null {
  if (seats < LOW_SEATS_THRESHOLD) {
    return null;
  }
  return (
    <p className="mt-1 flex items-center gap-2 text-sm text-ink-600">
      <SeatIcon />
      <span className="tabular">{seats} seats left</span>
    </p>
  );
}

/** Soft circles and a dotted arc over the header gradient; decorative. */
function HeaderPattern(): ReactElement {
  return (
    <svg
      className="pointer-events-none absolute inset-0 size-full"
      viewBox="0 0 320 112"
      preserveAspectRatio="xMaxYMid slice"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="292" cy="-6" r="70" fill="#fff" fillOpacity="0.08" />
      <circle cx="250" cy="120" r="46" fill="#fff" fillOpacity="0.07" />
      <path
        d="M150 112c20-50 70-80 170-78"
        stroke="#fff"
        strokeOpacity="0.22"
        strokeWidth="2"
        strokeDasharray="2 7"
        strokeLinecap="round"
      />
    </svg>
  );
}

const iconProps = {
  className: 'mt-0.5 size-4 shrink-0 text-ink-400',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

function PinIcon(): ReactElement {
  return (
    <svg {...iconProps}>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

function ClockIcon(): ReactElement {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function SeatIcon(): ReactElement {
  return (
    <svg {...iconProps}>
      <path d="M6 11V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5M4 11h16v4H4zM6 15v5M18 15v5" />
    </svg>
  );
}
