import { useRef, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { useApi } from '../../api/apiContext';
import { toApiError } from '../../api/apiError';
import type { ApiError } from '../../api/apiError';
import { CATEGORIES } from '../../api/types';
import type { Event } from '../../api/types';
import { EVENT_MISSING_MESSAGE, splitAdminError } from '../../lib/adminErrors';
import {
  EMPTY_EVENT_FORM,
  EVENT_FORM_FIELDS,
  changedFields,
  eventToFormValues,
  toEventInput,
  validateEventForm,
} from '../../lib/eventForm';
import type { EventFormErrors, EventFormField, EventFormValues } from '../../lib/eventForm';
import { CATEGORY_STYLES } from '../events/categoryStyles';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { SelectField } from '../ui/SelectField';
import type { SelectOption } from '../ui/SelectField';
import { TextField } from '../ui/TextField';

/** Props of EventFormDialog. */
export interface EventFormDialogProps {
  /** The event to edit; without it the dialog creates a new event. */
  event?: Event;
  onClose: () => void;
  /** Called with the saved event after the API accepted it. */
  onSaved: (event: Event) => void;
  /** Called when the edited event no longer exists (404), so the page can reload. */
  onMissing: () => void;
}

const CATEGORY_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'Choose a category' },
  ...CATEGORIES.map((category) => ({ value: category, label: CATEGORY_STYLES[category].label })),
];

/**
 * The event form in a Modal, for creating (all fields, seats included) or editing (filled from
 * the event, no seats; only changed fields are sent and Save is disabled until something
 * changes). Values are checked like the backend before sending; server errors go on their
 * fields (EVENT_CODE_TAKEN on Event code) and the rest in an alert. Submit is disabled while
 * sending.
 *
 * @param props - The event to edit (if any) and the close, success and 404 handlers.
 * @returns The dialog.
 */
export function EventFormDialog({
  event,
  onClose,
  onSaved,
  onMissing,
}: EventFormDialogProps): ReactElement {
  const api = useApi();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<EventFormValues>(() =>
    event === undefined ? EMPTY_EVENT_FORM : eventToFormValues(event),
  );
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const changes = event === undefined ? null : changedFields(event, values);
  const unchanged = changes !== null && Object.keys(changes).length === 0;

  function check(): EventFormErrors {
    const found = validateEventForm(values, { now: new Date(), includeSeats: event === undefined });
    if (changes !== null && changes.dateTime === undefined) {
      delete found.dateTime;
    }
    return found;
  }

  function showFailure(failure: ApiError): void {
    if (event !== undefined && failure.status === 404) {
      setErrors({});
      setFormError(EVENT_MISSING_MESSAGE);
      onMissing();
      return;
    }
    const placed = splitAdminError(failure, EVENT_FORM_FIELDS, { EVENT_CODE_TAKEN: 'eventCode' });
    setErrors(placed.fieldErrors);
    setFormError(placed.formError);
  }

  async function handleSubmit(submitEvent: SubmitEvent<HTMLFormElement>): Promise<void> {
    submitEvent.preventDefault();
    if (pending || unchanged) {
      return;
    }
    const found = check();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setFormError(null);
    setPending(true);
    try {
      const saved =
        event === undefined || changes === null
          ? await api.events.create(toEventInput(values))
          : await api.events.update(event.id, changes);
      onSaved(saved);
    } catch (failure) {
      showFailure(toApiError(failure));
      setPending(false);
    }
  }

  const bind = (field: EventFormField) => ({
    value: values[field],
    error: errors[field],
    onChange: (change: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [field]: change.target.value }));
    },
  });

  const editing = event !== undefined;
  const submitLabel = editing
    ? pending
      ? 'Saving…'
      : 'Save changes'
    : pending
      ? 'Creating…'
      : 'Create event';

  return (
    <Modal
      size="lg"
      title={editing ? 'Edit event' : 'New event'}
      onClose={onClose}
      initialFocus={firstFieldRef}
    >
      <form noValidate onSubmit={(submitEvent) => void handleSubmit(submitEvent)}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            ref={firstFieldRef}
            label="Event code"
            autoComplete="off"
            placeholder="e.g. ROCK-2027"
            {...bind('eventCode')}
          />
          <SelectField label="Category" options={CATEGORY_OPTIONS} {...bind('category')} />
          <TextField label="Name" autoComplete="off" className="sm:col-span-2" {...bind('name')} />
          <TextField
            label="Venue"
            autoComplete="off"
            className="sm:col-span-2"
            {...bind('venue')}
          />
          <TextField
            label="Date and time"
            type="datetime-local"
            className="sm:col-span-2"
            {...bind('dateTime')}
          />
          <TextField
            label="Ticket price"
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 499.00"
            {...bind('ticketPrice')}
          />
          {editing ? (
            <p className="self-end rounded-xl bg-ink-50 px-3 py-2.5 text-sm text-ink-600 ring-1 ring-ink-200">
              Seats change only through Add seats and bookings.
            </p>
          ) : (
            <TextField
              label="Seats available"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 100"
              {...bind('seatsAvailable')}
            />
          )}
        </div>
        {formError !== null && (
          <Alert tone="error" className="mt-5">
            {formError}
          </Alert>
        )}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={unchanged}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
