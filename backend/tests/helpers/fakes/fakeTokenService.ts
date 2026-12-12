import type { Role } from '../../../src/generated/prisma/enums';
import {
  InvalidTokenError,
  type TokenClaims,
  type TokenService,
} from '../../../src/services/security/tokenService';

/**
 * TokenService for unit tests: `sign` records the claims and returns `token-for:<sub>:<role>`;
 * `verify` accepts exactly that format and rejects anything else with InvalidTokenError.
 */
export class FakeTokenService implements TokenService {
  readonly signed: TokenClaims[] = [];

  sign(claims: TokenClaims): string {
    this.signed.push(claims);
    return `token-for:${claims.sub}:${claims.role}`;
  }

  verify(token: string): TokenClaims {
    const match = /^token-for:([^:]+):(USER|ADMIN)$/.exec(token);
    if (match?.[1] === undefined || match[2] === undefined) {
      throw new InvalidTokenError('fake: unrecognised token');
    }
    return { sub: match[1], role: match[2] as Role };
  }
}
