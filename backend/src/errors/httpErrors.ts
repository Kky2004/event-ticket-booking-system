import { AppError } from './AppError';

/** 409 Conflict: the request clashes with existing data, e.g. a duplicate unique field. */
export class ConflictError extends AppError {
  /**
   * @param code - Stable error code, e.g. `EMAIL_TAKEN`.
   * @param message - Human-readable explanation for the client.
   */
  constructor(code: string, message: string) {
    super(409, code, message);
    this.name = 'ConflictError';
  }
}
