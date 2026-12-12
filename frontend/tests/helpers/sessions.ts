import type { User } from '../../src/api/types';
import type { Session } from '../../src/auth/tokenStorage';
import { makeToken, toEpochSeconds } from './tokens';

/**
 * Builds a user (USER role unless overridden).
 *
 * @param overrides - Fields to change.
 * @returns The user.
 */
export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'a5ff04a4-2d19-4aa2-abf5-2d6c76c269a0',
    email: 'asha@example.com',
    name: 'Asha',
    role: 'USER',
    createdAt: '2026-12-12T09:00:00.000Z',
    ...overrides,
  };
}

/**
 * Builds a session whose token expires at the given time (default: one hour from the current,
 * possibly faked, clock).
 *
 * @param user - The session's user.
 * @param expiresAt - When the token expires.
 * @returns The session.
 */
export function makeSession(
  user: User = makeUser(),
  expiresAt: Date = new Date(Date.now() + 60 * 60 * 1000),
): Session {
  return {
    token: makeToken({ sub: user.id, role: user.role, exp: toEpochSeconds(expiresAt) }),
    user,
  };
}
