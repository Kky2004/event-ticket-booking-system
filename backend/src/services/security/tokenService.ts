import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { JwtDuration } from '../../config/env';
import { Role } from '../../generated/prisma/enums';
import type { Clock } from '../../lib/clock';

/** The claims an access token carries: the user id (`sub`) and their role. */
export interface TokenClaims {
  sub: string;
  role: Role;
}

/** Thrown by TokenService.verify for any token that must not be trusted. */
export class InvalidTokenError extends Error {
  /**
   * @param reason - Why the token was rejected (for logs; never sent to clients).
   */
  constructor(reason: string) {
    super(reason);
    this.name = 'InvalidTokenError';
  }
}

/** Issues and verifies access tokens, abstracted so services do not depend on a JWT library. */
export interface TokenService {
  /**
   * @param claims - Subject (user id) and role.
   * @returns A signed access token.
   */
  sign(claims: TokenClaims): string;

  /**
   * @param token - An access token from a client.
   * @returns The verified claims.
   * @throws {InvalidTokenError} If the token is malformed, forged, expired or has bad claims.
   */
  verify(token: string): TokenClaims;
}

/** What a verified token payload must contain; anything else is rejected. */
const verifiedClaimsSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(Role),
  // Required so a token can never be valid forever; jwt.verify has already checked it.
  exp: z.number(),
});

/** TokenService issuing and verifying HS256-signed JWTs (jsonwebtoken). */
export class JwtTokenService implements TokenService {
  /**
   * @param secret - HMAC secret (JWT_SECRET), at least 32 characters.
   * @param expiresIn - Token lifetime (JWT_EXPIRES_IN), e.g. `1h`.
   * @param clock - Source of the issuing time (`iat`); `exp` is `iat + expiresIn`.
   */
  constructor(
    private readonly secret: string,
    private readonly expiresIn: JwtDuration,
    private readonly clock: Clock,
  ) {}

  /**
   * Signs a token whose payload is exactly `sub`, `role`, `iat` and `exp`.
   *
   * @param claims - Subject (user id) and role.
   * @returns The signed JWT.
   */
  sign(claims: TokenClaims): string {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000);
    // Copy the two claims explicitly so nothing else can leak into the payload.
    const payload: TokenClaims & { iat: number } = {
      sub: claims.sub,
      role: claims.role,
      iat: issuedAt,
    };
    return jwt.sign(payload, this.secret, {
      algorithm: 'HS256',
      expiresIn: this.expiresIn,
    });
  }

  /**
   * Verifies a token: HS256 only, signed with this secret, not expired according to the
   * injected Clock, and carrying a non-empty string `sub`, a known `role` and a numeric `exp`.
   *
   * @param token - An access token from a client.
   * @returns The verified `sub` and `role`.
   * @throws {InvalidTokenError} If any of those checks fails.
   */
  verify(token: string): TokenClaims {
    let payload: unknown;
    try {
      payload = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
        // Expiry is judged against the injected clock, not the system time.
        clockTimestamp: Math.floor(this.clock.now().getTime() / 1000),
      });
    } catch (error) {
      throw new InvalidTokenError(error instanceof Error ? error.message : 'verification failed');
    }
    const claims = verifiedClaimsSchema.safeParse(payload);
    if (!claims.success) {
      throw new InvalidTokenError('token payload has missing or invalid claims');
    }
    return { sub: claims.data.sub, role: claims.data.role };
  }
}
