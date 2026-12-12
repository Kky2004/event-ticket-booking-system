import type { Role } from '../../generated/prisma/enums';
import type { Clock } from '../../lib/clock';

/** The claims an access token carries: the user id (`sub`) and their role. */
export interface TokenClaims {
  sub: string;
  role: Role;
}

/** Issues access tokens, abstracted so services do not depend on a JWT library. */
export interface TokenService {
  /**
   * @param claims - Subject (user id) and role.
   * @returns A signed access token.
   */
  sign(claims: TokenClaims): string;
}

/** Not implemented yet (RED stub). */
export class JwtTokenService implements TokenService {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor, @typescript-eslint/no-empty-function -- RED stub, replaced in GREEN
  constructor(_secret: string, _expiresIn: string, _clock: Clock) {}

  sign(_claims: TokenClaims): string {
    return '';
  }
}
