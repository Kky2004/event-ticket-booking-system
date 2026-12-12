import type { TokenClaims, TokenService } from '../../../src/services/security/tokenService';

/** TokenService for unit tests: records the claims and returns `token-for:<sub>:<role>`. */
export class FakeTokenService implements TokenService {
  readonly signed: TokenClaims[] = [];

  sign(claims: TokenClaims): string {
    this.signed.push(claims);
    return `token-for:${claims.sub}:${claims.role}`;
  }
}
