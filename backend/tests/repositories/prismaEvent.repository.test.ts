import { ConflictError, NotFoundError } from '../../src/errors/httpErrors';
import { Prisma } from '../../src/generated/prisma/client';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Category } from '../../src/generated/prisma/enums';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';

/**
 * Builds a Prisma known-request error shaped like the one Prisma 7.10.1 + PrismaPg throws for
 * a duplicate event code (confirmed in a real run): the violated constraint is reported under
 * meta.driverAdapterError.cause.constraint, here as `{ index: 'Event_eventCode_key' }`.
 */
function knownRequestError(
  code: string,
  constraint?: object,
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code,
    clientVersion: '7.10.1',
    meta: {
      modelName: 'Event',
      driverAdapterError: {
        cause: { kind: 'UniqueConstraintViolation', constraint, table: 'Event' },
      },
    },
  });
}

/** A PrismaEventRepository whose underlying prisma.event.create rejects with `error`. */
function repositoryWhoseCreateFails(error: unknown): PrismaEventRepository {
  const prisma = { event: { create: jest.fn().mockRejectedValue(error) } };
  return new PrismaEventRepository(prisma as unknown as PrismaClient);
}

const newEvent = {
  eventCode: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: Category.CONCERT,
  dateTime: new Date('2099-03-01T19:30:00.000Z'),
  ticketPrice: new Prisma.Decimal('49.99'),
  seatsAvailable: 200,
};

describe('PrismaEventRepository.create error mapping', () => {
  it.each([
    ['index', { index: 'Event_eventCode_key' }],
    ['fields', { fields: ['eventCode'] }],
  ])(
    'maps P2002 on the eventCode constraint (reported by %s) to ConflictError EVENT_CODE_TAKEN',
    async (_shape, constraint) => {
      const attempt = repositoryWhoseCreateFails(knownRequestError('P2002', constraint)).create(
        newEvent,
      );

      await expect(attempt).rejects.toBeInstanceOf(ConflictError);
      await expect(attempt).rejects.toMatchObject({
        statusCode: 409,
        code: 'EVENT_CODE_TAKEN',
        message: 'An event with this event code already exists',
      });
    },
  );

  it.each([
    ['another unique constraint', knownRequestError('P2002', { index: 'Event_other_key' })],
    ['an unknown constraint', knownRequestError('P2002')],
    ['a different Prisma error code', knownRequestError('P2025', { index: 'Event_eventCode_key' })],
    ['a non-Prisma error', new Error('connection lost')],
  ])('rethrows %s unchanged', async (_case, error) => {
    await expect(repositoryWhoseCreateFails(error).create(newEvent)).rejects.toBe(error);
  });
});

/**
 * A Prisma P2025 shaped like the one Prisma 7.10.1 throws for an update of a missing Event
 * (confirmed in a real run): meta is { modelName: 'Event', operation: 'an update' }.
 */
function recordNotFoundError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    'An operation failed because it depends on one or more records that were required but not found. No record was found for an update.',
    {
      code: 'P2025',
      clientVersion: '7.10.1',
      meta: { modelName: 'Event', operation: 'an update' },
    },
  );
}

/** A PrismaEventRepository whose underlying prisma.event.update rejects with `error`. */
function repositoryWhoseUpdateFails(error: unknown): PrismaEventRepository {
  const prisma = { event: { update: jest.fn().mockRejectedValue(error) } };
  return new PrismaEventRepository(prisma as unknown as PrismaClient);
}

describe('PrismaEventRepository.update error mapping', () => {
  const id = '00000000-0000-4000-8000-000000000000';

  it('maps P2025 (record not found) to 404 NOT_FOUND "Event not found"', async () => {
    const attempt = repositoryWhoseUpdateFails(recordNotFoundError()).update(id, { name: 'X' });

    await expect(attempt).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Event not found',
    });
  });

  it.each([
    ['a different Prisma error code', knownRequestError('P2003', { index: 'Event_other_key' })],
    ['a non-Prisma error', new Error('connection lost')],
  ])('rethrows %s unchanged', async (_case, error) => {
    await expect(repositoryWhoseUpdateFails(error).update(id, { name: 'X' })).rejects.toBe(error);
  });
});

describe('PrismaEventRepository.update eventCode conflict mapping', () => {
  const id = '00000000-0000-4000-8000-000000000000';

  it.each([
    ['index', { index: 'Event_eventCode_key' }],
    ['fields', { fields: ['eventCode'] }],
  ])(
    'maps P2002 on the eventCode constraint (reported by %s) to ConflictError EVENT_CODE_TAKEN',
    async (_shape, constraint) => {
      const attempt = repositoryWhoseUpdateFails(knownRequestError('P2002', constraint)).update(
        id,
        {
          eventCode: 'JAZZ-2027',
        },
      );

      await expect(attempt).rejects.toBeInstanceOf(ConflictError);
      await expect(attempt).rejects.toMatchObject({ statusCode: 409, code: 'EVENT_CODE_TAKEN' });
    },
  );

  it.each([
    ['another unique constraint', knownRequestError('P2002', { index: 'Event_other_key' })],
    ['an unknown constraint', knownRequestError('P2002')],
    ['a different Prisma error code', knownRequestError('P2003', { index: 'Event_eventCode_key' })],
    ['a non-Prisma error', new Error('connection lost')],
  ])('rethrows %s unchanged', async (_case, error) => {
    await expect(
      repositoryWhoseUpdateFails(error).update(id, { eventCode: 'JAZZ-2027' }),
    ).rejects.toBe(error);
  });
});

/** A PrismaEventRepository whose underlying prisma.event.delete rejects with `error`. */
function repositoryWhoseDeleteFails(error: unknown): PrismaEventRepository {
  const prisma = { event: { delete: jest.fn().mockRejectedValue(error) } };
  return new PrismaEventRepository(prisma as unknown as PrismaClient);
}

describe('PrismaEventRepository.delete error mapping', () => {
  const id = '00000000-0000-4000-8000-000000000000';

  it('maps P2025 (record not found) to 404 NOT_FOUND "Event not found"', async () => {
    const attempt = repositoryWhoseDeleteFails(recordNotFoundError()).delete(id);

    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    await expect(attempt).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Event not found',
    });
  });

  it('maps P2003 on Booking_eventId_fkey to ConflictError 409 EVENT_HAS_BOOKINGS', async () => {
    const attempt = repositoryWhoseDeleteFails(restrictViolation('Booking_eventId_fkey')).delete(
      id,
    );

    await expect(attempt).rejects.toBeInstanceOf(ConflictError);
    await expect(attempt).rejects.toMatchObject({
      statusCode: 409,
      code: 'EVENT_HAS_BOOKINGS',
      message: 'This event has bookings and cannot be deleted',
    });
  });

  it.each([
    ['P2003 on another foreign key', restrictViolation('Booking_userId_fkey')],
    ['P2003 with no constraint reported', restrictViolation(undefined)],
    [
      'a different Prisma error code',
      knownRequestError('P2002', { index: 'Booking_eventId_fkey' }),
    ],
    ['a non-Prisma error', new Error('connection lost')],
  ])('rethrows %s unchanged', async (_case, error) => {
    await expect(repositoryWhoseDeleteFails(error).delete(id)).rejects.toBe(error);
  });
});

/**
 * Builds a P2003 shaped like the one Prisma 7.10.1 + PrismaPg throws when deleting an Event
 * that a Booking still references (confirmed in a real run): kind RestrictViolation,
 * PostgreSQL code 23001, constraint `{ index: '<name>' }` (omitted when `index` is undefined).
 */
function restrictViolation(index: string | undefined): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Foreign key constraint violated', {
    code: 'P2003',
    clientVersion: '7.10.1',
    meta: {
      modelName: 'Event',
      driverAdapterError: {
        name: 'DriverAdapterError',
        cause: {
          originalCode: '23001',
          kind: 'RestrictViolation',
          ...(index === undefined ? {} : { constraint: { index } }),
        },
      },
    },
  });
}
