import type { ReactElement } from 'react';
import type { Event } from '../../api/types';

/** Props of DeleteEventDialog. */
export interface DeleteEventDialogProps {
  event: Event;
  onClose: () => void;
  /** Called after the API deleted the event. */
  onDeleted: () => void;
  /** Called when the event no longer exists (404), so the page can reload. */
  onMissing: () => void;
}

/**
 * Asks to confirm deleting an event, naming it, and deletes it through the API.
 *
 * @param _props - The event and the close, success and 404 handlers.
 * @returns The dialog.
 */
export function DeleteEventDialog(_props: DeleteEventDialogProps): ReactElement {
  throw new Error('Not implemented');
}
