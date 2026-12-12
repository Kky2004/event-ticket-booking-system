import type { ReactElement } from 'react';
import type { Booking, MyBooking } from '../../api/types';

/** Props of CancelBookingDialog. */
export interface CancelBookingDialogProps {
  booking: MyBooking;
  onClose: () => void;
  /** Called with the cancelled booking after the API confirmed it. */
  onCancelled: (booking: Booking) => void;
  /** Called after the API refused, so the page can reload the list. */
  onFailed: () => void;
}

/**
 * Asks to confirm a cancellation, naming the event and the tickets, and cancels through the
 * API.
 *
 * @param _props - The booking and the close, success and failure handlers.
 * @returns The dialog.
 */
export function CancelBookingDialog(_props: CancelBookingDialogProps): ReactElement {
  throw new Error('Not implemented');
}
