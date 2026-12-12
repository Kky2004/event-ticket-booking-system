import type { ReactElement } from 'react';
import type { Event } from '../../api/types';

/** Props of EventFormDialog. */
export interface EventFormDialogProps {
  onClose: () => void;
  /** Called with the saved event after the API accepted it. */
  onSaved: (event: Event) => void;
}

/**
 * The event form in a Modal: code, name, venue, category, date and time, price and seats,
 * checked like the backend before it is sent.
 *
 * @param _props - The close and success handlers.
 * @returns The dialog.
 */
export function EventFormDialog(_props: EventFormDialogProps): ReactElement {
  throw new Error('Not implemented');
}
