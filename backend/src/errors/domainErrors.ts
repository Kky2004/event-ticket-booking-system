import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from './httpErrors';

/**
 * The error for an event id that matches no event. Shared by the service check and the
 * repository's P2025 mapping so both respond identically.
 *
 * @returns A 404 NotFoundError with code NOT_FOUND.
 */
export function eventNotFoundError(): NotFoundError {
  return new NotFoundError('NOT_FOUND', 'Event not found');
}

/**
 * The error for an event whose date and time is not after the current time.
 *
 * @returns A 400 ValidationError with a detail on `dateTime`.
 */
export function eventDateNotInFutureError(): ValidationError {
  return new ValidationError([
    { path: 'dateTime', message: 'Event date and time must be in the future' },
  ]);
}

/**
 * The error for an event code that is empty after normalisation.
 *
 * @returns A 400 ValidationError with a detail on `eventCode`.
 */
export function emptyEventCodeError(): ValidationError {
  return new ValidationError([{ path: 'eventCode', message: 'Event code must not be empty' }]);
}

/**
 * The error for an event code that another event already uses. Shared by the service
 * check and the repository's unique-constraint mapping so both respond identically.
 *
 * @returns A 409 ConflictError with code EVENT_CODE_TAKEN.
 */
export function eventCodeTakenError(): ConflictError {
  return new ConflictError('EVENT_CODE_TAKEN', 'An event with this event code already exists');
}

/**
 * The error for registering an email that already has an account. Shared by the service
 * check and the repository's unique-constraint mapping so both respond identically.
 *
 * @returns A 409 ConflictError with code EMAIL_TAKEN.
 */
export function emailTakenError(): ConflictError {
  return new ConflictError('EMAIL_TAKEN', 'An account with this email already exists');
}

/**
 * The error for a failed login. Deliberately identical for an unknown email and a wrong
 * password, so responses do not reveal which accounts exist.
 *
 * @returns A 401 UnauthorizedError with code INVALID_CREDENTIALS.
 */
export function invalidCredentialsError(): UnauthorizedError {
  return new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password');
}

/**
 * The error for a request without a usable access token. Deliberately identical for a
 * missing header, a wrong scheme and a malformed, forged or expired token.
 *
 * @returns A 401 UnauthorizedError with code UNAUTHORIZED.
 */
export function unauthenticatedError(): UnauthorizedError {
  return new UnauthorizedError('UNAUTHORIZED', 'Missing or invalid access token');
}

/**
 * The error for an authenticated caller who is not an admin.
 *
 * @returns A 403 ForbiddenError with code FORBIDDEN.
 */
export function adminRequiredError(): ForbiddenError {
  return new ForbiddenError('FORBIDDEN', 'Admin access required');
}

/** Largest ticket count accepted: the maximum of PostgreSQL's 32-bit `Int` column. */
export const MAX_TICKETS = 2147483647;

/**
 * The error for a ticket count that is not a whole number from 1 to MAX_TICKETS.
 *
 * @returns A 400 BadRequestError with code INVALID_TICKETS and a detail on `tickets`.
 */
export function invalidTicketsError(): BadRequestError {
  const message = `Tickets must be a whole number from 1 to ${String(MAX_TICKETS)}`;
  return new BadRequestError('INVALID_TICKETS', message, [{ path: 'tickets', message }]);
}

/**
 * The error for booking more tickets than the event has seats left. Shared by the service
 * check and the repository's atomic write, so losing a race responds identically. It never
 * says how many seats are left.
 *
 * @returns A 400 BadRequestError with code INSUFFICIENT_SEATS and a detail on `tickets`.
 */
export function insufficientSeatsError(): BadRequestError {
  const message = 'Not enough seats available for this booking';
  return new BadRequestError('INSUFFICIENT_SEATS', message, [{ path: 'tickets', message }]);
}

/**
 * The error for booking (or cancelling a booking for) an event whose dateTime is at or
 * before the current time.
 *
 * @returns A 400 BadRequestError with code EVENT_ALREADY_STARTED.
 */
export function eventAlreadyStartedError(): BadRequestError {
  return new BadRequestError('EVENT_ALREADY_STARTED', 'This event has already started');
}

/**
 * The error for a booking id that matches no booking. Shared by the service check and the
 * repository's atomic cancel, so a booking that vanishes mid-cancel responds identically.
 *
 * @returns A 404 NotFoundError with code NOT_FOUND.
 */
export function bookingNotFoundError(): NotFoundError {
  return new NotFoundError('NOT_FOUND', 'Booking not found');
}

/**
 * The error for cancelling someone else's booking (admins included). It names no owner and
 * no booking details, so non-owners learn nothing about the booking.
 *
 * @returns A 403 ForbiddenError with code NOT_BOOKING_OWNER.
 */
export function notBookingOwnerError(): ForbiddenError {
  return new ForbiddenError('NOT_BOOKING_OWNER', 'You can only cancel your own bookings');
}

/**
 * The error for cancelling a booking that is already CANCELLED. Shared by the service check
 * and the repository's atomic cancel, so losing a race to a concurrent cancel responds
 * identically. It reveals no dates.
 *
 * @returns A 409 ConflictError with code BOOKING_ALREADY_CANCELLED.
 */
export function bookingAlreadyCancelledError(): ConflictError {
  return new ConflictError('BOOKING_ALREADY_CANCELLED', 'This booking is already cancelled');
}

/**
 * The error for deleting an event that still has bookings (CONFIRMED or CANCELLED: the
 * Booking.event foreign key is Restrict, so any booking row blocks the delete). It reveals no
 * booking details or counts.
 *
 * @returns A 409 ConflictError with code EVENT_HAS_BOOKINGS.
 */
export function eventHasBookingsError(): ConflictError {
  return new ConflictError('EVENT_HAS_BOOKINGS', 'This event has bookings and cannot be deleted');
}

/** Largest seat count an event can hold: the maximum of PostgreSQL's 32-bit `Int` column. */
export const MAX_SEATS = 2147483647;

/**
 * The error for a seat count to add that is not a whole number from 1 to MAX_SEATS.
 *
 * @returns A 400 BadRequestError with code INVALID_SEATS and a detail on `seats`.
 */
export function invalidSeatsError(): BadRequestError {
  const message = `Seats must be a whole number from 1 to ${String(MAX_SEATS)}`;
  return new BadRequestError('INVALID_SEATS', message, [{ path: 'seats', message }]);
}

/**
 * The error for adding seats that would take an event past MAX_SEATS. Shared by the service
 * check and the repository's atomic increment, so losing a race to another admin responds
 * identically. It reveals no seat counts.
 *
 * @returns A 400 BadRequestError with code SEATS_LIMIT_EXCEEDED and a detail on `seats`.
 */
export function seatsLimitExceededError(): BadRequestError {
  const message = 'Adding these seats would exceed the maximum number of seats for an event';
  return new BadRequestError('SEATS_LIMIT_EXCEEDED', message, [{ path: 'seats', message }]);
}
