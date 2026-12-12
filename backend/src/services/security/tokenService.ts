import jwt from 'jsonwebtoken';
import type { JwtDuration } from '../../config/env';
import type { Role } from '../../generated/prisma/enums';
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

/** TokenService issuing HS256-signed JWTs (jsonwebtoken). */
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

  /** Not implemented yet (RED stub). */
  verify(_token: string): TokenClaims {
    return { sub: '', role: 'USER' };
  }
}
