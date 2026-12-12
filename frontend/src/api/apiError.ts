import { isAxiosError } from 'axios';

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
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (!isAxiosError(error)) {
    return unknownError(null);
  }
  if (error.response === undefined) {
    return new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE });
  }
  const { status } = error.response;
  const data: unknown = error.response.data;
  const body = readErrorBody(data);
  return body === null ? unknownError(status) : new ApiError({ status, ...body });
}

function unknownError(status: number | null): ApiError {
  return new ApiError({ status, code: UNKNOWN_ERROR, message: UNKNOWN_ERROR_MESSAGE });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

/** The backend's `{ error: { code, message, details? } }`, or null for any other body. */
function readErrorBody(
  data: unknown,
): { code: string; message: string; details: ErrorDetail[] } | null {
  if (!isRecord(data) || !isRecord(data.error)) {
    return null;
  }
  const { code, message, details } = data.error;
  if (!isNonEmptyString(code) || !isNonEmptyString(message)) {
    return null;
  }
  return { code, message, details: Array.isArray(details) ? details.filter(isErrorDetail) : [] };
}

function isErrorDetail(value: unknown): value is ErrorDetail {
  return isRecord(value) && typeof value.path === 'string' && typeof value.message === 'string';
}
