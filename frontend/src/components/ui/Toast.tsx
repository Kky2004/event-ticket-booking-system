import { useEffect } from 'react';
import type { ReactElement } from 'react';

/** How long a toast stays before it hides itself. */
export const TOAST_DURATION_MS = 6000;

/** Props of Toast. */
export interface ToastProps {
  /** The message to show; null shows nothing (the live region stays in the page). */
  message: string | null;
  /** Called when the toast hides itself or the user dismisses it. Keep it stable. */
  onDismiss: () => void;
}

/**
 * A short confirmation in a polite live region ("Notifications") that hides itself after
 * {@link TOAST_DURATION_MS} or when dismissed. The region is always rendered, so screen
 * readers announce a message when it appears.
 *
 * @param props - The message and the dismiss handler.
 * @returns The live region.
 */
export function Toast({ message, onDismiss }: ToastProps): ReactElement {
  useEffect(() => {
    if (message === null) {
      return undefined;
    }
    const timer = setTimeout(onDismiss, TOAST_DURATION_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [message, onDismiss]);

  return (
    <div
      role="region"
      aria-label="Notifications"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4"
    >
      {message !== null && (
        <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-night-900 py-2.5 pr-2 pl-2.5 text-sm text-white shadow-lifted motion-safe:animate-rise">
          <span
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-success-700 text-white"
            aria-hidden="true"
          >
            <svg
              className="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <p>{message}</p>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={onDismiss}
            className="focus-ring-dark inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-night-200 hover:bg-white/10 hover:text-white"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
    </div>
  );
}
