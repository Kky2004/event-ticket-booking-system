import { useRef, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { useApi } from '../../api/apiContext';
import { CATEGORIES } from '../../api/types';
import type { Event } from '../../api/types';
import { EMPTY_EVENT_FORM, toEventInput, validateEventForm } from '../../lib/eventForm';
import type { EventFormErrors, EventFormField, EventFormValues } from '../../lib/eventForm';
import { CATEGORY_STYLES } from '../events/categoryStyles';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { SelectField } from '../ui/SelectField';
import type { SelectOption } from '../ui/SelectField';
import { TextField } from '../ui/TextField';

/** Props of EventFormDialog. */
export interface EventFormDialogProps {
  onClose: () => void;
  /** Called with the saved event after the API accepted it. */
  onSaved: (event: Event) => void;
}

const CATEGORY_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'Choose a category' },
  ...CATEGORIES.map((category) => ({ value: category, label: CATEGORY_STYLES[category].label })),
];

/**
 * The event form in a Modal: code, name, venue, category, date and time, price and seats,
 * checked like the backend before it is sent. The submit button is disabled while sending.
 *
 * @param props - The close and success handlers.
 * @returns The dialog.
 */
export function EventFormDialog({ onClose, onSaved }: EventFormDialogProps): ReactElement {
  const api = useApi();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<EventFormValues>(EMPTY_EVENT_FORM);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [pending, setPending] = useState(false);

  async function handleSubmit(submitEvent: SubmitEvent<HTMLFormElement>): Promise<void> {
    submitEvent.preventDefault();
    if (pending) {
      return;
    }
    const found = validateEventForm(values, { now: new Date(), includeSeats: true });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setPending(true);
    try {
      onSaved(await api.events.create(toEventInput(values)));
    } catch {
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

  return (
    <Modal title="New event" onClose={onClose} initialFocus={firstFieldRef}>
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
          <TextField
            label="Seats available"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 100"
            {...bind('seatsAvailable')}
          />
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? 'Creating…' : 'Create event'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
