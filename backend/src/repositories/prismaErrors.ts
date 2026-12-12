import { Prisma } from '../generated/prisma/client';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

/**
 * The violated constraint as reported by Prisma ORM 7 driver adapters, found at
 * `meta.driverAdapterError.cause.constraint`: `{ fields: string[] }` or `{ index: string }`.
 */
function readConstraint(meta: unknown): UnknownRecord | undefined {
  if (!isRecord(meta) || !isRecord(meta.driverAdapterError)) {
    return undefined;
  }
  const cause = meta.driverAdapterError.cause;
  return isRecord(cause) && isRecord(cause.constraint) ? cause.constraint : undefined;
}

/**
 * Tells whether an error is a Prisma unique-constraint violation (P2002) on one specific
 * model field. Anything it cannot positively identify returns false, so callers rethrow it.
 *
 * @param error - The caught error.
 * @param model - Prisma model name, e.g. `User`.
 * @param field - Field with the unique constraint, e.g. `email`.
 * @returns True only for a P2002 whose constraint is that model's field.
 */
export function isUniqueViolationOn(error: unknown, model: string, field: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return false;
  }
  if (
    isRecord(error.meta) &&
    error.meta.modelName !== undefined &&
    error.meta.modelName !== model
  ) {
    return false;
  }
  const constraint = readConstraint(error.meta);
  if (constraint === undefined) {
    return false;
  }
  if (Array.isArray(constraint.fields)) {
    return constraint.fields.includes(field);
  }
  // Prisma's default name for a @unique index is <Model>_<field>_key.
  return constraint.index === `${model}_${field}_key`;
}

/**
 * Tells whether an error is Prisma's "record required but not found" (P2025), e.g. from an
 * update or delete whose row no longer exists.
 *
 * @param error - The caught error.
 * @returns True only for a PrismaClientKnownRequestError with code P2025.
 */
export function isRecordNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

/**
 * Tells whether an error is a Prisma foreign-key violation (P2003) on one named constraint.
 * Prisma 7.10.1 + PrismaPg reports it at meta.driverAdapterError.cause.constraint as
 * `{ index: '<constraint name>' }` (confirmed in a real run for `Booking_userId_fkey`).
 *
 * @param error - The caught error.
 * @param constraintName - The foreign key's name, e.g. `Booking_userId_fkey`.
 * @returns True only for a P2003 whose constraint is the named one.
 */
export function isForeignKeyViolationOn(error: unknown, constraintName: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2003') {
    return false;
  }
  return readConstraint(error.meta)?.index === constraintName;
}
