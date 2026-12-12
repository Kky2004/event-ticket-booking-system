/** One-way password hashing, abstracted so services do not depend on bcrypt directly. */
export interface PasswordHasher {
  /**
   * @param plain - The plain-text password.
   * @returns A salted hash that is safe to store.
   */
  hash(plain: string): Promise<string>;

  /**
   * @param plain - The plain-text password to check.
   * @param hash - A hash previously produced by `hash`.
   * @returns True if the password matches the hash.
   */
  compare(plain: string, hash: string): Promise<boolean>;
}
