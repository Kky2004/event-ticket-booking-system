import { ConflictError } from '../../src/errors/httpErrors';
import { Prisma } from '../../src/generated/prisma/client';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { PrismaUserRepository } from '../../src/repositories/prismaUser.repository';

/**
 * Builds a Prisma known-request error shaped like the ones Prisma 7.10.1 + PrismaPg throws:
 * the violated constraint is reported under meta.driverAdapterError.cause.constraint.
 */
function knownRequestError(
  code: string,
  constraint?: object,
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code,
    clientVersion: '7.10.1',
    meta: {
      modelName: 'User',
      driverAdapterError: {
        cause: { kind: 'UniqueConstraintViolation', constraint, table: 'User' },
      },
    },
  });
}

/** A PrismaUserRepository whose underlying prisma.user.create rejects with `error`. */
function repositoryWhoseCreateFails(error: unknown): PrismaUserRepository {
  const prisma = { user: { create: jest.fn().mockRejectedValue(error) } };
  return new PrismaUserRepository(prisma as unknown as PrismaClient);
}

const newUser = { email: 'asha@example.com', name: 'Asha', passwordHash: 'hash' };

describe('PrismaUserRepository.create error mapping', () => {
  it.each([
    ['index', { index: 'User_email_key' }],
    ['fields', { fields: ['email'] }],
  ])(
    'maps P2002 on the email constraint (reported by %s) to ConflictError EMAIL_TAKEN',
    async (_shape, constraint) => {
      const attempt = repositoryWhoseCreateFails(knownRequestError('P2002', constraint)).create(
        newUser,
      );

      await expect(attempt).rejects.toBeInstanceOf(ConflictError);
      await expect(attempt).rejects.toMatchObject({ code: 'EMAIL_TAKEN', statusCode: 409 });
    },
  );

  it.each([
    ['another unique constraint', knownRequestError('P2002', { index: 'User_other_key' })],
    ['an unknown constraint', knownRequestError('P2002')],
    ['a different Prisma error code', knownRequestError('P2025', { index: 'User_email_key' })],
    ['a non-Prisma error', new Error('connection lost')],
  ])('rethrows %s unchanged', async (_case, error) => {
    await expect(repositoryWhoseCreateFails(error).create(newUser)).rejects.toBe(error);
  });
});
