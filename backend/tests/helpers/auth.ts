import { randomUUID } from 'node:crypto';
import { loadConfig } from '../../src/config/env';
import type { Role } from '../../src/generated/prisma/enums';
import { systemClock, type Clock } from '../../src/lib/clock';
import { JwtTokenService } from '../../src/services/security/tokenService';

/**
 * Signs a real access token, as login would, for the app built by createTestApp.
 * authenticate does no database lookup, so the user does not have to exist, except where a
 * route stores the user's id (bookings: Booking.userId is a foreign key; use makeUser).
 *
 * @param role - Role claim of the token.
 * @param userId - Subject claim; a random id by default.
 * @param clock - Issuing time; pass a fixed past Clock to get an already-expired token.
 * @returns The value for an `Authorization` header: `Bearer <token>`.
 */
export function bearerTokenFor(
  role: Role,
  userId: string = randomUUID(),
  clock: Clock = systemClock,
): string {
  const config = loadConfig(process.env);
  const tokens = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn, clock);
  return `Bearer ${tokens.sign({ sub: userId, role })}`;
}
