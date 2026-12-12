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
import { Spinner } from '../components/ui/Spinner';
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            id="admin-heading"
            ref={headingRef}
            tabIndex={-1}
            className="rounded text-3xl font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Manage events
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-600">
            Only upcoming events are listed. Events that have started can&apos;t be edited, deleted
            or given more seats here.
          </p>
        </div>
        <Button
          onClick={() => {
            setForm('new');
          }}
        >
          New event
        </Button>
      </div>
      <div className="mt-8">
        {state.status === 'loading' && (
          <div className="flex justify-center py-16">
            <Spinner label="Loading events" className="size-8 text-brand-600" />
          </div>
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
            <div className="card py-12 text-center">
              <p className="font-display text-lg font-bold text-ink-900">No upcoming events</p>
              <p className="mt-1 text-sm text-ink-600">Create one with New event.</p>
            </div>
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
