import { useCallback, useState } from 'react';
import type { ReactElement } from 'react';
import { useApi } from '../api/apiContext';
import type { Event } from '../api/types';
import { AddSeatsDialog } from '../components/admin/AddSeatsDialog';
import { AdminEventList } from '../components/admin/AdminEventList';
import { DeleteEventDialog } from '../components/admin/DeleteEventDialog';
import { EventFormDialog } from '../components/admin/EventFormDialog';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { Toast } from '../components/ui/Toast';
import { useFocusRequest } from '../hooks/useFocusRequest';
import { useLatestRequest } from '../hooks/useLatestRequest';

/** Events changed here (e.g. new seat counts), shown until the list they apply to is replaced. */
interface LocalUpdates {
  list: readonly Event[];
  byId: ReadonlyMap<string, Event>;
}

const seatsText = (count: number): string => `${String(count)} ${count === 1 ? 'seat' : 'seats'}`;

/**
 * Admin event management: the upcoming events (GET /events/search with no filters) as a table
 * or cards, with Edit, Add seats and Delete per event and a New event button. Started events
 * are not listed by the API, so they cannot be managed here (a known limitation).
 *
 * @returns The page.
 */
export function AdminEventsPage(): ReactElement {
  const api = useApi();
  const loadEvents = useCallback(() => api.events.search({}), [api]);
  const { state, retry, refresh } = useLatestRequest<Event[]>(loadEvents);
  /** The open form: 'new' for create, an event for edit, null when closed. */
  const [form, setForm] = useState<Event | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Event | null>(null);
  const [addingSeats, setAddingSeats] = useState<Event | null>(null);
  const [updates, setUpdates] = useState<LocalUpdates | null>(null);
  /** Events deleted here, hidden at once while the list reloads. */
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const { ref: headingRef, requestFocus: focusHeading } = useFocusRequest<HTMLHeadingElement>();
  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  /** After a successful save: close the form, confirm it, and reload the list in place. */
  function handleSaved(message: string): void {
    setForm(null);
    setToast(message);
    refresh();
  }

  /**
   * After a delete: drop the row at once, confirm it, move focus to the heading (the row's
   * Delete button is gone), and reload the list in place.
   */
  function handleDeleted(event: Event): void {
    setDeleting(null);
    setDeletedIds((current) => new Set(current).add(event.id));
    setToast(`Deleted ${event.name}.`);
    focusHeading();
    refresh();
  }

  /** After seats were added: show the new count at once, confirm it, and reload in place. */
  function handleSeatsAdded(updated: Event, seatsAdded: number): void {
    setAddingSeats(null);
    if (state.status === 'success') {
      const list = state.data;
      setUpdates((current) => {
        const byId = new Map(current?.list === list ? current.byId : []);
        byId.set(updated.id, updated);
        return { list, byId };
      });
    }
    setToast(
      `Added ${seatsText(seatsAdded)} to ${updated.name}. It now has ${seatsText(updated.seatsAvailable)}.`,
    );
    refresh();
  }

  const events =
    state.status === 'success'
      ? state.data
          .filter((event) => !deletedIds.has(event.id))
          .map((event) =>
            updates?.list === state.data ? (updates.byId.get(event.id) ?? event) : event,
          )
      : [];

  return (
    <section aria-labelledby="admin-heading">
      <div className="bg-night-gradient relative overflow-hidden rounded-3xl px-5 py-8 text-white shadow-lifted sm:px-8 sm:py-10">
        <ConsoleArt />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-highlight uppercase">
              Admin console
            </p>
            <h1
              id="admin-heading"
              ref={headingRef}
              tabIndex={-1}
              className="mt-2 rounded text-4xl font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-highlight sm:text-5xl"
            >
              Manage events
            </h1>
            <p className="mt-3 max-w-2xl text-sm text-night-200">
              Only upcoming events are listed. Events that have started can&apos;t be edited,
              deleted or given more seats here.
            </p>
          </div>
          <Button
            variant="action"
            onClick={() => {
              setForm('new');
            }}
          >
            <PlusIcon />
            New event
          </Button>
        </div>
      </div>
      <div className="mt-8">
        {state.status === 'loading' && (
          <LoadingSkeleton label="Loading events" layout="table-rows" />
        )}
        {state.status === 'error' && (
          <Alert tone="error" title="Could not load events">
            <p>{state.error.message}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={retry}>
              Retry
            </Button>
          </Alert>
        )}
        {state.status === 'success' &&
          (events.length === 0 ? (
            <EmptyState
              art="calendar"
              title="No upcoming events"
              description="Create one with New event."
            />
          ) : (
            <AdminEventList
              events={events}
              onEdit={setForm}
              onAddSeats={setAddingSeats}
              onDelete={setDeleting}
            />
          ))}
      </div>
      {form !== null && (
        <EventFormDialog
          event={form === 'new' ? undefined : form}
          onClose={() => {
            setForm(null);
          }}
          onSaved={(event) => {
            handleSaved(form === 'new' ? `Created ${event.name}.` : `Saved ${event.name}.`);
          }}
          onMissing={refresh}
        />
      )}
      {deleting !== null && (
        <DeleteEventDialog
          event={deleting}
          onClose={() => {
            setDeleting(null);
          }}
          onDeleted={() => {
            handleDeleted(deleting);
          }}
          onMissing={refresh}
        />
      )}
      {addingSeats !== null && (
        <AddSeatsDialog
          event={addingSeats}
          onClose={() => {
            setAddingSeats(null);
          }}
          onAdded={handleSeatsAdded}
          onMissing={refresh}
        />
      )}
      <Toast message={toast} onDismiss={dismissToast} />
    </section>
  );
}

/** A plus sign for New event; decorative. */
function PlusIcon(): ReactElement {
  return (
    <svg
      className="size-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** A small bar chart and a ticket behind the header text; decorative, hidden on phones. */
function ConsoleArt(): ReactElement {
  return (
    <svg
      className="pointer-events-none absolute top-4 right-40 hidden h-28 w-48 opacity-70 lg:block"
      viewBox="0 0 192 112"
      fill="none"
      aria-hidden="true"
    >
      <rect x="12" y="62" width="18" height="40" rx="5" fill="#4f46e5" />
      <rect x="40" y="40" width="18" height="62" rx="5" fill="#7c3aed" />
      <rect x="68" y="20" width="18" height="82" rx="5" fill="#e11d48" />
      <rect x="96" y="50" width="18" height="52" rx="5" fill="#a5b4fc" fillOpacity="0.6" />
      <path
        d="m140 18 2.6 5.4 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.9Z"
        fill="#fbbf24"
      />
      <circle cx="170" cy="70" r="3" fill="#fbbf24" fillOpacity="0.7" />
    </svg>
  );
}
