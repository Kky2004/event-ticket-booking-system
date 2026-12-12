import { useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { useApi } from '../../api/apiContext';
import { toApiError } from '../../api/apiError';
import type { Event } from '../../api/types';
import { ADMIN_ONLY_MESSAGE, EVENT_MISSING_MESSAGE } from '../../lib/adminErrors';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

/** Props of DeleteEventDialog. */
export interface DeleteEventDialogProps {
  event: Event;
  onClose: () => void;
  /** Called after the API deleted the event. */
  onDeleted: () => void;
  /** Called when the event no longer exists (404), so the page can reload. */
  onMissing: () => void;
}

/** Refusals that trying again cannot fix. */
const FINAL_ERRORS = new Set(['EVENT_HAS_BOOKINGS', 'NOT_FOUND']);

/**
 * Asks to confirm deleting an event, naming it and its code, and deletes it through the API.
 * Focus starts on "Keep event", the safe choice. A refusal is explained in the dialog
 * (EVENT_HAS_BOOKINGS, a 404 that also reloads the list, a 403); only network-type failures can
 * be retried.
 *
 * @param props - The event and the close, success and 404 handlers.
 * @returns The dialog.
 */
export function DeleteEventDialog({
  event,
  onClose,
  onDeleted,
  onMissing,
}: DeleteEventDialogProps): ReactElement {
  const api = useApi();
  const keepRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const finalError = error !== null && FINAL_ERRORS.has(error.code);

  async function confirm(): Promise<void> {
    if (pending || finalError) {
      return;
    }
    setError(null);
    setPending(true);
    try {
      await api.events.remove(event.id);
      onDeleted();
    } catch (failure) {
      const apiError = toApiError(failure);
      setPending(false);
      if (apiError.status === 404) {
        setError({ code: 'NOT_FOUND', message: EVENT_MISSING_MESSAGE });
        onMissing();
      } else if (apiError.status === 403) {
        setError({ code: apiError.code, message: ADMIN_ONLY_MESSAGE });
      } else {
        setError({ code: apiError.code, message: apiError.message });
      }
    }
  }

  return (
    <Modal title="Delete event" onClose={onClose} initialFocus={keepRef}>
      <div className="flex gap-4">
        <span
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-danger-50 text-danger-700 ring-1 ring-danger-100"
          aria-hidden="true"
        >
          <svg
            className="size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
          </svg>
        </span>
        <p className="text-ink-700">
          Delete <span className="font-semibold break-words">{event.name}</span> (
          <span className="rounded-md bg-brand-50 px-1.5 font-mono text-sm text-brand-800 break-all">
            {event.eventCode}
          </span>
          )? This cannot be undone.
        </p>
      </div>
      {error !== null && (
        <Alert tone="error" className="mt-4">
          {error.message}
        </Alert>
      )}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button ref={keepRef} variant="secondary" onClick={onClose}>
          Keep event
        </Button>
        <Button
          variant="danger"
          disabled={finalError}
          loading={pending}
          onClick={() => {
            void confirm();
          }}
        >
          {pending ? 'Deleting…' : 'Delete event'}
        </Button>
      </div>
    </Modal>
  );
}
