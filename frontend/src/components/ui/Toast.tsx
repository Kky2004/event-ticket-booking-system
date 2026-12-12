import type { ReactElement } from 'react';

/** How long a toast stays before it hides itself. */
export const TOAST_DURATION_MS = 6000;

/** Props of Toast. */
export interface ToastProps {
  /** The message to show; null shows nothing (the live region stays in the page). */
  message: string | null;
  /** Called when the toast hides itself or the user dismisses it. */
  onDismiss: () => void;
}

/**
 * A short confirmation in a polite live region ("Notifications") that hides itself after
 * {@link TOAST_DURATION_MS} or when dismissed.
 *
 * @param _props - The message and the dismiss handler.
 * @returns The live region.
 */
export function Toast(_props: ToastProps): ReactElement {
  throw new Error('Not implemented');
}
