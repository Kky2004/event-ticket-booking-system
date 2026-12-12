/** One field-level problem, as the backend lists it in `error.details`. */
export interface ErrorDetail {
  /** The failing field, e.g. `email`, or `body` for the whole body. */
  path: string;
  message: string;
}

/** Code for a request that got no response (offline, server down, timeout). */
export const NETWORK_ERROR = 'NETWORK_ERROR';

/** Code for a failure without the backend's error format (HTML page, plain text, bug). */
export const UNKNOWN_ERROR = 'UNKNOWN_ERROR';

/** Shown for NETWORK_ERROR. */
export const NETWORK_ERROR_MESSAGE =
  'Cannot reach the server. Check your connection and try again.';

/** Shown for UNKNOWN_ERROR; never the raw response body or stack text. */
export const UNKNOWN_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/** Every failed API call rejects with an ApiError, so the UI handles one shape only. */
export class ApiError extends Error {
  /** HTTP status, or null when there was no response. */
  readonly status: number | null;
  /** The backend's error code (e.g. `EMAIL_TAKEN`), NETWORK_ERROR or UNKNOWN_ERROR. */
  readonly code: string;
  /** Field-level problems; empty when the backend sent none. */
  readonly details: readonly ErrorDetail[];

  /**
   * @param init - Status, code, user-facing message and field details.
   */
  constructor(init: {
    status: number | null;
    code: string;
    message: string;
    details?: readonly ErrorDetail[];
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? [];
  }
}

/**
 * Converts anything a request can throw into an ApiError: the backend's
 * `{ error: { code, message, details? } }` body when present; NETWORK_ERROR when no response
 * arrived; otherwise UNKNOWN_ERROR with a generic message.
 *
 * @param error - What the HTTP call threw.
 * @returns The matching ApiError (an ApiError is returned unchanged).
 */
export function toApiError(_error: unknown): ApiError {
  throw new Error('Not implemented');
}
