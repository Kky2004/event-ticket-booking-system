import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/** What useFocusRequest returns. */
export interface FocusRequest<T extends HTMLElement> {
  /** Attach to the element that should receive focus. */
  ref: RefObject<T | null>;
  /** Focuses the element after the next render (once a closing dialog has given focus back). */
  requestFocus: () => void;
}

/**
 * Moves focus to an element after the render that follows a request. Used when the control
 * that opened a dialog disappears (a cancelled booking's button, a deleted row), so focus lands
 * somewhere sensible instead of on <body>.
 *
 * @returns The ref to attach and the function that asks for focus.
 */
export function useFocusRequest<T extends HTMLElement>(): FocusRequest<T> {
  const ref = useRef<T>(null);
  const [requests, setRequests] = useState(0);

  useEffect(() => {
    if (requests > 0) {
      ref.current?.focus();
    }
  }, [requests]);

  const requestFocus = useCallback(() => {
    setRequests((count) => count + 1);
  }, []);

  return { ref, requestFocus };
}
