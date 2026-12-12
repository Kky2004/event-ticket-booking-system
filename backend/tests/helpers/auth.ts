import { randomUUID } from 'node:crypto';
import { loadConfig } from '../../src/config/env';
import type { Role } from '../../src/generated/prisma/enums';
import { systemClock } from '../../src/lib/clock';
import { JwtTokenService } from '../../src/services/security/tokenService';

/**
 * Signs a real access token, as login would, for the app built by createTestApp.
 * authenticate does no database lookup, so the user does not have to exist.
 *
 * @param role - Role claim of the token.
 * @param userId - Subject claim; a random id by default.
 * @returns The value for an `Authorization` header: `Bearer <token>`.
 */
export function bearerTokenFor(role: Role, userId: string = randomUUID()): string {
  const config = loadConfig(process.env);
  const tokens = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn, systemClock);
  return `Bearer ${tokens.sign({ sub: userId, role })}`;
}
