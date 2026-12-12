import type { PrismaClient, User } from '../generated/prisma/client';
import type { NewUser, UserRepository } from './user.repository';

/** Not implemented yet (RED stub). */
export class PrismaUserRepository implements UserRepository {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor, @typescript-eslint/no-empty-function -- RED stub, replaced in GREEN
  constructor(_prisma: PrismaClient) {}

  findByEmail(_email: string): Promise<User | null> {
    return Promise.reject(new Error('Not implemented'));
  }

  create(_data: NewUser): Promise<User> {
    return Promise.reject(new Error('Not implemented'));
  }
}
