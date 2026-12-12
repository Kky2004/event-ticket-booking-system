import type { ReactElement, ReactNode, RefObject } from 'react';

/** Props of Modal. */
export interface ModalProps {
  /** The dialog's title, which also names it. */
  title: string;
  /** Called on Esc, the backdrop or the close button. */
  onClose: () => void;
  /** The element to focus first; defaults to the first focusable element. */
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/**
 * A modal dialog: moves focus in and keeps it there, closes on Esc and backdrop click,
 * returns focus to where it was, and locks page scroll while open.
 *
 * @param _props - Title, close handler, initial focus and content.
 * @returns The dialog, rendered into document.body.
 */
export function Modal(_props: ModalProps): ReactElement {
  throw new Error('Not implemented');
}
