import type { ReactElement } from 'react';
import type { Event } from '../../api/types';

/** Props of BookTicketsDialog. */
export interface BookTicketsDialogProps {
  event: Event;
  onClose: () => void;
}

/**
 * The booking dialog: event summary, a ticket count picker bounded by the seats left, the live
 * total and Confirm.
 *
 * @param _props - The event and the close handler.
 * @returns The dialog.
 */
export function BookTicketsDialog(_props: BookTicketsDialogProps): ReactElement {
  throw new Error('Not implemented');
}
