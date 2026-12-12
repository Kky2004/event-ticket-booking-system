import { emailTakenError } from '../errors/domainErrors';
import type { PrismaClient, User } from '../generated/prisma/client';
import { isUniqueViolationOn } from './prismaErrors';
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

  /**
   * Stores a new user.
   *
   * @param data - The new user's email, name and password hash.
   * @returns The stored user.
   * @throws {ConflictError} EMAIL_TAKEN if the email's unique constraint is violated, e.g.
   *   when two registrations for the same email race past the service's check.
   */
  async create(data: NewUser): Promise<User> {
    try {
      return await this.prisma.user.create({ data });
    } catch (error) {
      if (isUniqueViolationOn(error, 'User', 'email')) {
        throw emailTakenError();
      }
      throw error;
    }
  }
}
