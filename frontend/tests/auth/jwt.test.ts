import { describe, expect, it } from 'vitest';
import { decodeJwtPayload, readExpiry } from '../../src/auth/jwt';
import { makeToken } from '../helpers/tokens';

const EXP = 1_797_000_000; // 2026-12-11T14:40:00Z

describe('decodeJwtPayload', () => {
  it('decodes an unpadded base64url payload', () => {
    const token = makeToken({ sub: 'user-1', role: 'USER', exp: EXP });

    expect(decodeJwtPayload(token)).toEqual({ sub: 'user-1', role: 'USER', exp: EXP });
  });

  it('decodes a payload that keeps its = padding', () => {
    const payload = { sub: 'ab', exp: EXP }; // 29 bytes of JSON: needs padding
    const token = makeToken(payload, { padded: true });

    expect(token.split('.')[1]).toMatch(/=$/);
    expect(decodeJwtPayload(token)).toEqual(payload);
  });

  it('decodes base64url characters - and _ (bytes that are + and / in plain base64)', () => {
    // "???" and ">>>" encode to "Pz8/" and "Pj4+" in base64: / and + in the payload part.
    const payload = { note: '??? >>> ~~~', exp: EXP };
    const token = makeToken(payload);

    expect(token.split('.')[1]).toMatch(/[-_]/);
    expect(decodeJwtPayload(token)).toEqual(payload);
  });

  it('decodes UTF-8 text correctly', () => {
    const payload = { name: 'Ásha Kumari ✓ 日本 🎟', exp: EXP };

    expect(decodeJwtPayload(makeToken(payload))).toEqual(payload);
  });

  it('does not check the signature', () => {
    const [header, payload] = makeToken({ exp: EXP }).split('.');

    expect(decodeJwtPayload(`${header ?? ''}.${payload ?? ''}.not-a-real-signature`)).toEqual({
      exp: EXP,
    });
  });

  it.each([
    ['an empty string', ''],
    ['one part', 'abc'],
    ['two parts', 'abc.def'],
    ['four parts', 'a.b.c.d'],
    ['an empty payload', 'abc..sig'],
    ['non-base64url characters', 'abc.p@y!load.sig'],
    ['padding in the middle', 'abc.ey=J9.sig'],
  ])('returns null for %s', (_label, token) => {
    expect(decodeJwtPayload(token)).toBeNull();
  });

  it.each([
    ['not JSON', Buffer.from('hello', 'utf8')],
    ['a JSON array', Buffer.from('[1,2]', 'utf8')],
    ['JSON null', Buffer.from('null', 'utf8')],
    ['a JSON number', Buffer.from('42', 'utf8')],
    ['invalid UTF-8', Buffer.from([0x7b, 0xff, 0xfe, 0x7d])],
  ])('returns null when the payload is %s', (_label, bytes) => {
    expect(decodeJwtPayload(makeToken(bytes))).toBeNull();
  });
});

describe('readExpiry', () => {
  it('returns exp (seconds) as a Date', () => {
    expect(readExpiry(makeToken({ sub: 'u', exp: EXP }))).toEqual(new Date(EXP * 1000));
  });

  it('reads exp from a padded token too', () => {
    expect(readExpiry(makeToken({ sub: 'ab', exp: EXP }, { padded: true }))).toEqual(
      new Date(EXP * 1000),
    );
  });

  it('returns null for a malformed token', () => {
    expect(readExpiry('not-a-jwt')).toBeNull();
  });

  it.each([
    ['missing', { sub: 'u' }],
    ['a string', { exp: String(EXP) }],
    ['null', { exp: null }],
    ['a boolean', { exp: true }],
    ['an object', { exp: { value: EXP } }],
  ])('returns null when exp is %s', (_label, payload) => {
    expect(readExpiry(makeToken(payload))).toBeNull();
  });

  it('returns null when exp is not finite (1e400 parses as Infinity)', () => {
    const bytes = Buffer.from('{"exp":1e400}', 'utf8');

    expect(readExpiry(makeToken(bytes))).toBeNull();
  });
});
