import { randomUUID } from 'node:crypto';
import type { User } from '../../../src/generated/prisma/client';
import { Role } from '../../../src/generated/prisma/enums';
import type { NewUser, UserRepository } from '../../../src/repositories/user.repository';

/** Test double for UserRepository that keeps users in an array (unit tests only). */
export class InMemoryUserRepository implements UserRepository {
  readonly users: User[] = [];

  findByEmail(email: string): Promise<User | null> {
    return Promise.resolve(this.users.find((user) => user.email === email) ?? null);
  }

  create(data: NewUser): Promise<User> {
    const user: User = { id: randomUUID(), role: Role.USER, createdAt: new Date(), ...data };
    this.users.push(user);
    return Promise.resolve(user);
  }
}
