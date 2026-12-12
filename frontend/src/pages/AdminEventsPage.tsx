import { useCallback, useState } from 'react';
import type { ReactElement } from 'react';
import { useApi } from '../api/apiContext';
import type { Event } from '../api/types';
import { AdminEventList } from '../components/admin/AdminEventList';
import { EventFormDialog } from '../components/admin/EventFormDialog';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { Toast } from '../components/ui/Toast';
import { useLatestRequest } from '../hooks/useLatestRequest';

const doNothing = (): void => undefined;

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
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  /** After a successful save: close the form, confirm it, and reload the list in place. */
  function handleSaved(message: string): void {
    setForm(null);
    setToast(message);
    refresh();
  }

  return (
    <section aria-labelledby="admin-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="admin-heading" className="text-3xl font-bold">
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
          (state.data.length === 0 ? (
            <div className="card py-12 text-center">
              <p className="font-display text-lg font-bold text-ink-900">No upcoming events</p>
              <p className="mt-1 text-sm text-ink-600">Create one with New event.</p>
            </div>
          ) : (
            <AdminEventList
              events={state.data}
              onEdit={setForm}
              onAddSeats={doNothing}
              onDelete={doNothing}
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
      <Toast message={toast} onDismiss={dismissToast} />
    </section>
  );
}
