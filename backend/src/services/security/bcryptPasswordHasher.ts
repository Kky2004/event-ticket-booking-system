import bcrypt from 'bcryptjs';
import type { PasswordHasher } from './passwordHasher';

/** PasswordHasher using bcrypt (pure-JS bcryptjs, so no native build step on Windows). */
export class BcryptPasswordHasher implements PasswordHasher {
  /**
   * @param rounds - bcrypt cost factor (BCRYPT_ROUNDS); each +1 doubles the work.
   */
  constructor(private readonly rounds: number) {}

  /** @inheritdoc */
  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.rounds);
  }

  /** Not implemented yet (RED stub). */
  compare(_plain: string, _hash: string): Promise<boolean> {
    return Promise.resolve(false);
  }
}
