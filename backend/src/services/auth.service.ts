import { emailTakenError } from '../errors/domainErrors';
import type { User } from '../generated/prisma/client';
import type { UserRepository } from '../repositories/user.repository';
import { normalizeEmail } from '../utils/normalizeEmail';
import type { PasswordHasher } from './security/passwordHasher';
import type { TokenService } from './security/tokenService';

/** Input for registering a new account. */
export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

/** Credentials for logging in. */
export interface LoginInput {
  email: string;
  password: string;
}

/** A successful login: an access token and the logged-in user. */
export interface LoginResult {
  token: string;
  user: PublicUser;
}

/** A user as exposed by the API: everything except the password hash. */
export type PublicUser = Omit<User, 'passwordHash'>;

/** Registration and login use cases. */
export class AuthService {
  /**
   * @param users - Where users are stored.
   * @param passwordHasher - Hashes passwords before they are stored.
   * @param tokens - Issues access tokens on login.
   */
  constructor(
    private readonly users: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  /**
   * Registers a new user, storing only a hash of their password.
   * The email is normalised (trimmed, lowercased) before the uniqueness check and storage.
   *
   * @param input - The new user's email, name and plain-text password.
   * @returns The created user without the password hash.
   * @throws {ConflictError} EMAIL_TAKEN if a user with that email already exists.
   */
  async register(input: RegisterInput): Promise<PublicUser> {
    const email = normalizeEmail(input.email);
    if (await this.users.findByEmail(email)) {
      throw emailTakenError();
    }
    const passwordHash = await this.passwordHasher.hash(input.password);
    const user = await this.users.create({ email, name: input.name, passwordHash });
    return toPublicUser(user);
  }

  /**
   * Not implemented yet (RED stub).
   *
   * @param _input - Email and plain-text password.
   * @returns Never resolves successfully yet.
   */
  login(_input: LoginInput): Promise<LoginResult> {
    return Promise.reject(new Error(`Not implemented (${typeof this.tokens})`));
  }
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
  };
}
