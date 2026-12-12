import type { PasswordHasher } from '../../../src/services/security/passwordHasher';

/**
 * PasswordHasher that holds every hash() call until `parties` calls are waiting, then
 * releases them together. AuthService hashes after its duplicate-email check, so this
 * guarantees concurrent registrations all pass that check before any of them inserts,
 * making the database unique constraint the only thing that can stop the duplicate.
 */
export class BarrierPasswordHasher implements PasswordHasher {
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly parties: number) {}

  async hash(plain: string): Promise<string> {
    await new Promise<void>((release) => {
      this.waiting.push(release);
      if (this.waiting.length >= this.parties) {
        this.waiting.splice(0).forEach((releaseOne) => {
          releaseOne();
        });
      }
    });
    return `hashed:${plain}`;
  }

  compare(plain: string, hash: string): Promise<boolean> {
    return Promise.resolve(hash === `hashed:${plain}`);
  }
}
