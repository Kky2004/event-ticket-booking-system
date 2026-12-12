import jwt from 'jsonwebtoken';
import type { JwtPayload } from 'jsonwebtoken';
import type { Clock } from '../../../src/lib/clock';
import { InvalidTokenError, JwtTokenService } from '../../../src/services/security/tokenService';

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

describe('JwtTokenService.verify', () => {
  const secret = 'test-secret-that-is-at-least-32-chars!!';
  const issuedAt = new Date('2026-06-01T12:00:00.000Z');
  const issuedAtSeconds = issuedAt.getTime() / 1000;
  const clockAt = (date: Date): Clock => ({ now: () => date });
  const issuer = new JwtTokenService(secret, '1h', clockAt(issuedAt));

  /** A verifier whose clock reads the given number of seconds after issuedAt. */
  function verifierAt(secondsAfterIssue: number, verifySecret = secret): JwtTokenService {
    return new JwtTokenService(
      verifySecret,
      '1h',
      clockAt(new Date(issuedAt.getTime() + secondsAfterIssue * 1000)),
    );
  }

  function base64url(value: object): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  it('returns the claims of a valid token', () => {
    const token = issuer.sign({ sub: 'user-123', role: 'ADMIN' });

    expect(verifierAt(60).verify(token)).toEqual({ sub: 'user-123', role: 'ADMIN' });
  });

  it('still accepts a token one second before it expires', () => {
    const token = issuer.sign({ sub: 'user-123', role: 'USER' });

    expect(verifierAt(3599).verify(token)).toEqual({ sub: 'user-123', role: 'USER' });
  });

  it('rejects a token once the injected clock passes exp', () => {
    const token = issuer.sign({ sub: 'user-123', role: 'USER' });

    expect(() => verifierAt(3600).verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a token signed with a different secret', () => {
    const token = issuer.sign({ sub: 'user-123', role: 'USER' });

    expect(() => verifierAt(60, 'another-secret-that-is-at-least-32-chars').verify(token)).toThrow(
      InvalidTokenError,
    );
  });

  it('rejects an unsigned token (alg none)', () => {
    const payload = {
      sub: 'user-123',
      role: 'ADMIN',
      iat: issuedAtSeconds,
      exp: issuedAtSeconds + 3600,
    };
    const token = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url(payload)}.`;

    expect(() => verifierAt(60).verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a token signed with another algorithm (HS512)', () => {
    const payload: Record<string, unknown> = {
      sub: 'user-123',
      role: 'USER',
      iat: issuedAtSeconds,
    };
    const token = jwt.sign(payload, secret, {
      algorithm: 'HS512',
      expiresIn: '1h',
    });

    expect(() => verifierAt(60).verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a token whose payload was tampered with', () => {
    const [header, , signature] = issuer.sign({ sub: 'user-123', role: 'USER' }).split('.');
    const forgedPayload = base64url({
      sub: 'user-123',
      role: 'ADMIN',
      iat: issuedAtSeconds,
      exp: issuedAtSeconds + 3600,
    });

    expect(() =>
      verifierAt(60).verify(`${header ?? ''}.${forgedPayload}.${signature ?? ''}`),
    ).toThrow(InvalidTokenError);
  });

  it('rejects a correctly signed token that has no exp claim', () => {
    const payload: Record<string, unknown> = {
      sub: 'user-123',
      role: 'USER',
      iat: issuedAtSeconds,
    };
    const tokenWithoutExpiry = jwt.sign(payload, secret, { algorithm: 'HS256' });

    expect(jwt.decode(tokenWithoutExpiry)).not.toHaveProperty('exp');
    expect(() => verifierAt(60).verify(tokenWithoutExpiry)).toThrow(InvalidTokenError);
  });

  it('still accepts a normal token, which always carries exp', () => {
    const token = issuer.sign({ sub: 'user-123', role: 'USER' });

    expect(jwt.decode(token)).toHaveProperty('exp');
    expect(verifierAt(60).verify(token)).toEqual({ sub: 'user-123', role: 'USER' });
  });

  it('rejects malformed input', () => {
    expect(() => verifierAt(60).verify('not-a-jwt')).toThrow(InvalidTokenError);
  });

  it.each([
    ['a missing sub', { role: 'USER' }],
    ['an empty sub', { sub: '', role: 'USER' }],
    ['a non-string sub', { sub: 123, role: 'USER' }],
    ['a missing role', { sub: 'user-123' }],
    ['an unknown role', { sub: 'user-123', role: 'SUPERUSER' }],
  ])('rejects a correctly signed token with %s', (_case, claims) => {
    const token = jwt.sign({ ...claims, iat: issuedAtSeconds }, secret, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });

    expect(() => verifierAt(60).verify(token)).toThrow(InvalidTokenError);
  });
});
