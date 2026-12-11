import type { User } from '../generated/prisma/client';

/** Data needed to create a user; id, role and createdAt come from the database defaults. */
export interface NewUser {
  email: string;
  name: string;
  passwordHash: string;
}

/** Persistence operations the auth service needs for users. */
export interface UserRepository {
  /**
   * @param email - Email address to look up.
   * @returns The user with that email, or null if none exists.
   */
  findByEmail(email: string): Promise<User | null>;

  /**
   * @param data - The new user's email, name and password hash.
   * @returns The stored user.
   */
  create(data: NewUser): Promise<User>;
}
