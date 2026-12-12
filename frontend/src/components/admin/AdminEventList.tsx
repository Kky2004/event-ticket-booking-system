import { useId } from 'react';
import type { ReactElement } from 'react';
import type { Event } from '../../api/types';
import { formatEventDate } from '../../lib/dates';
import { formatPrice } from '../../lib/money';
import { CATEGORY_STYLES } from '../events/categoryStyles';
import { Button } from '../ui/Button';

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
 * The admin's events: a table from md up and a card list on phones, each with Edit, Add seats
 * and Delete. API text is rendered as plain text only.
 *
 * @param props - The events and the action handlers.
 * @returns The table and the card list (one of them is hidden by screen size).
 */
export function AdminEventList({ events, ...actions }: AdminEventListProps): ReactElement {
  return (
    <>
      <table
        aria-label="Events"
        className="hidden w-full overflow-hidden rounded-2xl border border-ink-200 bg-white text-left text-sm shadow-card md:table"
      >
        <thead className="border-b border-ink-200 text-xs tracking-wide text-ink-500 uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              Code
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Event
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Date
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Price
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Seats
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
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

function EventRow({ event, ...actions }: { event: Event } & AdminEventActions): ReactElement {
  const nameId = useId();
  return (
    <tr className="align-top">
      <td className="px-4 py-3 font-mono text-xs text-ink-600 break-all">{event.eventCode}</td>
      <td className="px-4 py-3">
        <p id={nameId} className="font-semibold text-ink-900 break-words">
          {event.name}
        </p>
        <p className="text-ink-500 break-words">{venueAndCategory(event)}</p>
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-ink-700">
        <time dateTime={event.dateTime}>{formatEventDate(event.dateTime)}</time>
      </td>
      <td className="px-4 py-3 text-right whitespace-nowrap">
        <span className="tabular">{formatPrice(event.ticketPrice)}</span>
      </td>
      <td className="px-4 py-3 text-right">
        <span className="tabular">{event.seatsAvailable}</span>
      </td>
      <td className="px-4 py-3">
        <RowActions event={event} describedBy={nameId} {...actions} />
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
    <article aria-labelledby={nameId} className="card">
      <p className="font-mono text-xs text-ink-500 break-all">{event.eventCode}</p>
      <h2 id={nameId} className="mt-1 text-lg font-bold break-words">
        {event.name}
      </h2>
      <p className="text-sm text-ink-600 break-words">{venueAndCategory(event)}</p>
      <p className="text-sm text-ink-600">
        <time dateTime={event.dateTime}>{formatEventDate(event.dateTime)}</time>
      </p>
      <div className="mt-3 flex justify-between text-sm">
        <span className="tabular font-semibold">{formatPrice(event.ticketPrice)}</span>
        <span className="tabular text-ink-600">{event.seatsAvailable} seats</span>
      </div>
      <div className="mt-4">
        <RowActions event={event} describedBy={nameId} {...actions} />
      </div>
    </article>
  );
}

function RowActions({
  event,
  describedBy,
  onEdit,
  onAddSeats,
  onDelete,
}: { event: Event; describedBy: string } & AdminEventActions): ReactElement {
  return (
    <div className="flex flex-wrap justify-end gap-2">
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
        variant="ghost"
        size="sm"
        className="text-danger-700 hover:bg-danger-50"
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
