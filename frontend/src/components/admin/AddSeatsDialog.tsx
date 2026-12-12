import { useRef, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { useApi } from '../../api/apiContext';
import { toApiError } from '../../api/apiError';
import type { Event } from '../../api/types';
import { EVENT_MISSING_MESSAGE, splitAdminError } from '../../lib/adminErrors';
import { checkSeatsToAdd } from '../../lib/eventForm';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { TextField } from '../ui/TextField';

/** Props of AddSeatsDialog. */
export interface AddSeatsDialogProps {
  event: Event;
  onClose: () => void;
  /** Called with the updated event after the API added the seats. */
  onAdded: (event: Event, seatsAdded: number) => void;
  /** Called when the event no longer exists (404), so the page can reload. */
  onMissing: () => void;
}

const SEATS_FIELDS = ['seats'] as const;

/**
 * Asks how many seats to add to an event (a whole number from 1, keeping the total within the
 * backend's limit) and adds them through the API. INVALID_SEATS and SEATS_LIMIT_EXCEEDED go on
 * the field; a 404 (which also reloads the list), a 403 and other failures go in an alert. The
 * submit button is disabled while sending.
 *
 * @param props - The event and the close, success and 404 handlers.
 * @returns The dialog.
 */
export function AddSeatsDialog({
  event,
  onClose,
  onAdded,
  onMissing,
}: AddSeatsDialogProps): ReactElement {
  const api = useApi();
  const fieldRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(submitEvent: SubmitEvent<HTMLFormElement>): Promise<void> {
    submitEvent.preventDefault();
    if (pending) {
      return;
    }
    const checked = checkSeatsToAdd(value, event.seatsAvailable);
    setFormError(null);
    if ('error' in checked) {
      setFieldError(checked.error);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    try {
      onAdded(await api.events.addSeats(event.id, checked.seats), checked.seats);
    } catch (failure) {
      const apiError = toApiError(failure);
      setPending(false);
      if (apiError.status === 404) {
        setFormError(EVENT_MISSING_MESSAGE);
        onMissing();
        return;
      }
      const placed = splitAdminError(apiError, SEATS_FIELDS, {
        INVALID_SEATS: 'seats',
        SEATS_LIMIT_EXCEEDED: 'seats',
      });
      setFieldError(placed.fieldErrors.seats);
      setFormError(placed.formError);
    }
  }

  return (
    <Modal title="Add seats" onClose={onClose} initialFocus={fieldRef}>
      <form noValidate onSubmit={(submitEvent) => void handleSubmit(submitEvent)}>
        <div className="flex items-center gap-3 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100">
          <span
            className="bg-brand-gradient inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-white"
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
              <path d="M6 11V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5M4 11h16v4H4zM6 15v5M18 15v5" />
            </svg>
          </span>
          <p className="text-ink-800">
            <span className="font-semibold break-words">{event.name}</span> has{' '}
            <span className="tabular font-semibold">{event.seatsAvailable}</span>{' '}
            {event.seatsAvailable === 1 ? 'seat' : 'seats'} available.
          </p>
        </div>
        <TextField
          ref={fieldRef}
          label="Seats to add"
          inputMode="numeric"
          autoComplete="off"
          placeholder="e.g. 50"
          className="mt-5"
          value={value}
          error={fieldError}
          onChange={(change) => {
            setValue(change.target.value);
          }}
        />
        {formError !== null && (
          <Alert tone="error" className="mt-4">
            {formError}
          </Alert>
        )}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? 'Adding…' : 'Add seats'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
