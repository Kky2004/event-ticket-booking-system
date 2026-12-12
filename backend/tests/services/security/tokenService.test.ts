import jwt from 'jsonwebtoken';
import type { JwtPayload } from 'jsonwebtoken';
import type { Clock } from '../../../src/lib/clock';
import { JwtTokenService } from '../../../src/services/security/tokenService';

describe('JwtTokenService', () => {
  const secret = 'test-secret-that-is-at-least-32-chars!!';
  const issuedAt = new Date('2026-06-01T12:00:00.000Z');
  const issuedAtSeconds = issuedAt.getTime() / 1000;
  const fixedClock: Clock = { now: () => issuedAt };

  function signToken(): string {
    return new JwtTokenService(secret, '1h', fixedClock).sign({ sub: 'user-123', role: 'ADMIN' });
  }

  it('signs with HS256', () => {
    const decoded = jwt.decode(signToken(), { complete: true });

    expect(decoded?.header.alg).toBe('HS256');
  });

  it('carries only sub and role, issued at the clock time and expiring after JWT_EXPIRES_IN', () => {
    const payload = jwt.decode(signToken()) as JwtPayload | null;

    expect(payload).toEqual({
      sub: 'user-123',
      role: 'ADMIN',
      iat: issuedAtSeconds,
      exp: issuedAtSeconds + 3600,
    });
  });

  it('produces a token that verifies with the same secret when restricted to HS256', () => {
    const token = signToken();

    const verify = () =>
      jwt.verify(token, secret, { algorithms: ['HS256'], clockTimestamp: issuedAtSeconds });

    expect(verify).not.toThrow();
  });
});
