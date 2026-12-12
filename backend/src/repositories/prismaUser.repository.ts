import type { PrismaClient, User } from '../generated/prisma/client';
import type { NewUser, UserRepository } from './user.repository';

/** UserRepository backed by PostgreSQL through Prisma. */
export class PrismaUserRepository implements UserRepository {
  /**
   * @param prisma - Connected Prisma client.
   */
  constructor(private readonly prisma: PrismaClient) {}

  /** @inheritdoc */
  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  /** @inheritdoc */
  create(data: NewUser): Promise<User> {
    return this.prisma.user.create({ data });
  }
}
