import type { ReactElement } from 'react';
import type { Event } from '../../api/types';

/** Props of AddSeatsDialog. */
export interface AddSeatsDialogProps {
  event: Event;
  onClose: () => void;
  /** Called with the updated event after the API added the seats. */
  onAdded: (event: Event, seatsAdded: number) => void;
  /** Called when the event no longer exists (404), so the page can reload. */
  onMissing: () => void;
}

/**
 * Asks how many seats to add to an event and adds them through the API.
 *
 * @param _props - The event and the close, success and 404 handlers.
 * @returns The dialog.
 */
export function AddSeatsDialog(_props: AddSeatsDialogProps): ReactElement {
  throw new Error('Not implemented');
}
