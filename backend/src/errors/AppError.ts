/** One problem with a specific part of the request, e.g. a field that failed validation. */
export interface ErrorDetail {
  /** Dot-separated location of the problem, e.g. `password` or `items.0.qty`; `body` for the whole body. */
  path: string;
  /** Human-readable explanation; never contains the submitted value. */
  message: string;
}

/**
 * An expected, client-facing error. The error handler turns it into
 * `{ "error": { "code", "message", "details"? } }` with the given HTTP status.
 */
export class AppError extends Error {
  /**
   * @param statusCode - HTTP status to respond with.
   * @param code - Stable machine-readable error code, e.g. `EVENT_CODE_TAKEN`.
   * @param message - Human-readable explanation for the client.
   * @param details - Optional per-field problems, e.g. validation failures.
   */
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: readonly ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
