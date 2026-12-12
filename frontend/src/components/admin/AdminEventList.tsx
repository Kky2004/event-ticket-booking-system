import { useId } from 'react';
import type { ReactElement } from 'react';
import type { Event } from '../../api/types';
import { cx } from '../../lib/cx';
import { formatEventDate } from '../../lib/dates';
import { formatPrice } from '../../lib/money';
import { CATEGORY_STYLES } from '../events/categoryStyles';
import { LOW_SEATS_THRESHOLD } from '../events/EventCard';
import { Button } from '../ui/Button';
import { DateBadge } from '../ui/DateBadge';

/** What an admin can do with one event. */
export interface AdminEventActions {
  onEdit: (event: Event) => void;
  onAddSeats: (event: Event) => void;
  onDelete: (event: Event) => void;
}

/** Props of AdminEventList. */
export interface AdminEventListProps extends AdminEventActions {
  events: Event[];
}

/**
 * The admin's events: a table from md up (tinted header, row hover, code chips, a category
 * dot) and a card list on phones (a mini category header with the date badge), each with
 * Edit, Add seats and an outlined Delete. API text is rendered as plain text only.
 *
 * @param props - The events and the action handlers.
 * @returns The table and the card list (one of them is hidden by screen size).
 */
export function AdminEventList({ events, ...actions }: AdminEventListProps): ReactElement {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-3xl border border-ink-200/80 bg-white shadow-soft md:block">
        <table aria-label="Events" className="hidden w-full text-left text-sm md:table">
          <thead className="text-xs tracking-wider text-night-200 uppercase [&_th]:bg-night-900 [&_th]:shadow-[1px_0_0_var(--color-night-900)]">
            <tr>
              <th scope="col" className="px-5 py-3.5 font-semibold">
                Code
              </th>
              <th scope="col" className="px-5 py-3.5 font-semibold">
                Event
              </th>
              <th scope="col" className="px-5 py-3.5 font-semibold">
                Date
              </th>
              <th scope="col" className="px-5 py-3.5 text-right font-semibold">
                Price
              </th>
              <th scope="col" className="px-5 py-3.5 text-right font-semibold">
                Seats
              </th>
              <th scope="col" className="px-5 py-3.5 text-right font-semibold">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {events.map((event) => (
              <EventRow key={event.id} event={event} {...actions} />
            ))}
          </tbody>
        </table>
      </div>
      <ul aria-label="Events" className="space-y-4 md:hidden">
        {events.map((event) => (
          <li key={event.id}>
            <EventCardForAdmin event={event} {...actions} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** "<venue> · <category>". */
function venueAndCategory(event: Event): string {
  return `${event.venue} · ${CATEGORY_STYLES[event.category].label}`;
}

/** The event code as a monospace chip. */
function CodeChip({
  code,
  onColor = false,
  nowrap = false,
}: {
  code: string;
  onColor?: boolean;
  nowrap?: boolean;
}): ReactElement {
  return (
    <span
      className={cx(
        'inline-block rounded-lg px-2 py-0.5 font-mono text-xs font-semibold',
        nowrap ? 'whitespace-nowrap' : 'break-all',
        onColor
          ? 'bg-white/15 text-white ring-1 ring-white/25'
          : 'bg-brand-50 text-brand-800 ring-1 ring-brand-100',
      )}
    >
      {code}
    </span>
  );
}

/** Seat count, in rose when few are left. */
function seatsClass(seats: number): string {
  return seats < LOW_SEATS_THRESHOLD ? 'font-bold text-action-700' : 'font-semibold text-ink-800';
}

function EventRow({ event, ...actions }: { event: Event } & AdminEventActions): ReactElement {
  const nameId = useId();
  return (
    <tr className="align-middle motion-safe:transition-colors hover:bg-brand-50/50">
      <td className="px-5 py-4 whitespace-nowrap">
        <CodeChip code={event.eventCode} nowrap />
      </td>
      <td className="min-w-[12rem] px-5 py-4">
        <div className="flex items-start gap-3">
          <span
            className={cx(
              'mt-1.5 size-2.5 shrink-0 rounded-full',
              CATEGORY_STYLES[event.category].header,
            )}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p id={nameId} className="font-semibold text-ink-950 break-words">
              {event.name}
            </p>
            <p className="text-ink-600 break-words">{venueAndCategory(event)}</p>
          </div>
        </div>
      </td>
      <td className="min-w-[9.5rem] px-5 py-4 text-ink-700">
        <time dateTime={event.dateTime}>{formatEventDate(event.dateTime)}</time>
      </td>
      <td className="px-5 py-4 text-right whitespace-nowrap">
        <span className="tabular font-semibold text-ink-900">{formatPrice(event.ticketPrice)}</span>
      </td>
      <td className="px-5 py-4 text-right">
        <span className={cx('tabular', seatsClass(event.seatsAvailable))}>
          {event.seatsAvailable}
        </span>
      </td>
      <td className="px-5 py-4">
        <RowActions event={event} describedBy={nameId} nowrap {...actions} />
      </td>
    </tr>
  );
}

function EventCardForAdmin({
  event,
  ...actions
}: { event: Event } & AdminEventActions): ReactElement {
  const nameId = useId();
  return (
    <article
      aria-labelledby={nameId}
      className="overflow-hidden rounded-3xl border border-ink-200/80 bg-white shadow-soft"
    >
      <div
        className={cx(
          'flex items-center justify-between gap-3 px-4 py-3 text-white',
          CATEGORY_STYLES[event.category].header,
        )}
      >
        <CodeChip code={event.eventCode} onColor />
        <DateBadge dateTime={event.dateTime} onColor className="w-14 py-1.5" />
      </div>
      <div className="p-4">
        <h2 id={nameId} className="text-lg font-bold break-words">
          {event.name}
        </h2>
        <p className="text-sm text-ink-600 break-words">{venueAndCategory(event)}</p>
        <p className="text-sm text-ink-600">
          <time dateTime={event.dateTime}>{formatEventDate(event.dateTime)}</time>
        </p>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="tabular rounded-full bg-brand-50 px-3 py-1 font-display font-bold text-brand-800 ring-1 ring-brand-100">
            {formatPrice(event.ticketPrice)}
          </span>
          <span className={cx('tabular', seatsClass(event.seatsAvailable))}>
            {event.seatsAvailable} seats
          </span>
        </div>
        <div className="mt-4 border-t border-dashed border-ink-200 pt-4">
          <RowActions event={event} describedBy={nameId} {...actions} />
        </div>
      </div>
    </article>
  );
}

function RowActions({
  event,
  describedBy,
  nowrap = false,
  onEdit,
  onAddSeats,
  onDelete,
}: { event: Event; describedBy: string; nowrap?: boolean } & AdminEventActions): ReactElement {
  return (
    <div className={cx('flex justify-end gap-2', nowrap ? 'flex-nowrap' : 'flex-wrap')}>
      <Button
        variant="secondary"
        size="sm"
        aria-describedby={describedBy}
        onClick={() => {
          onEdit(event);
        }}
      >
        Edit
      </Button>
      <Button
        variant="secondary"
        size="sm"
        aria-describedby={describedBy}
        onClick={() => {
          onAddSeats(event);
        }}
      >
        Add seats
      </Button>
      <Button
        variant="danger-outline"
        size="sm"
        aria-describedby={describedBy}
        onClick={() => {
          onDelete(event);
        }}
      >
        Delete
      </Button>
    </div>
  );
}
