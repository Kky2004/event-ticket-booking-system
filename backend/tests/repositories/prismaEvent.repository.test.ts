import { ConflictError } from '../../src/errors/httpErrors';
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
