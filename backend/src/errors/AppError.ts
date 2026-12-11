/**
 * An expected, client-facing error. The error handler turns it into
 * `{ "error": { "code", "message" } }` with the given HTTP status.
 */
export class AppError extends Error {
  /**
   * @param statusCode - HTTP status to respond with.
   * @param code - Stable machine-readable error code, e.g. `EVENT_CODE_TAKEN`.
   * @param message - Human-readable explanation for the client.
   */
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
