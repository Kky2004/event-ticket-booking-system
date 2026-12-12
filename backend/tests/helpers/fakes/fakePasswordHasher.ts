import type { PasswordHasher } from '../../../src/services/security/passwordHasher';

/** Deterministic PasswordHasher for unit tests: `hash("pw")` is `"hashed:pw"`. */
export class FakePasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> {
    return Promise.resolve(`hashed:${plain}`);
  }

  compare(plain: string, hash: string): Promise<boolean> {
    return Promise.resolve(hash === `hashed:${plain}`);
  }
}
