import type { PasswordHasher } from './passwordHasher';

/** Not implemented yet (RED stub). */
export class BcryptPasswordHasher implements PasswordHasher {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor, @typescript-eslint/no-empty-function -- RED stub, replaced in GREEN
  constructor(_rounds: number) {}

  hash(_plain: string): Promise<string> {
    return Promise.reject(new Error('Not implemented'));
  }
}
