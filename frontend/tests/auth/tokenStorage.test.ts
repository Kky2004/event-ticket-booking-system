import { describe, expect, it, vi } from 'vitest';
import type { User } from '../../src/api/types';
import { SESSION_STORAGE_KEY, createTokenStorage } from '../../src/auth/tokenStorage';
import type { Session } from '../../src/auth/tokenStorage';
import { makeToken, toEpochSeconds } from '../helpers/tokens';

const NOW = new Date('2026-12-12T12:00:00.000Z');
const ONE_HOUR_LATER = new Date(NOW.getTime() + 60 * 60 * 1000);
const now = (): Date => NOW;

const user: User = {
  id: 'a5ff04a4-2d19-4aa2-abf5-2d6c76c269a0',
  email: 'asha@example.com',
  name: 'Asha',
  role: 'USER',
  createdAt: '2026-12-12T09:00:00.000Z',
};

function sessionExpiringAt(expiry: Date): Session {
  return { token: makeToken({ sub: user.id, role: user.role, exp: toEpochSeconds(expiry) }), user };
}

const validSession = sessionExpiringAt(ONE_HOUR_LATER);

/** A Storage whose methods throw (like a browser that blocks storage), except any overrides. */
function throwingStorage(
  overrides: Partial<Pick<Storage, 'getItem' | 'removeItem' | 'setItem'>> = {},
): Storage {
  const fail = (): never => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  };
  return {
    length: 0,
    clear: fail,
    getItem: fail,
    key: fail,
    removeItem: fail,
    setItem: fail,
    ...overrides,
  };
}

describe('createTokenStorage', () => {
  describe('save and load', () => {
    it('saves the session as JSON under etb.session and loads it back', () => {
      const storage = createTokenStorage({ now });

      storage.save(validSession);

      expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? 'null')).toEqual(validSession);
      expect(storage.load()).toEqual(validSession);
    });

    it('uses localStorage by default', () => {
      createTokenStorage({ now }).save(validSession);

      expect(SESSION_STORAGE_KEY).toBe('etb.session');
      expect(localStorage.getItem('etb.session')).not.toBeNull();
    });

    it('loads an ADMIN session', () => {
      const admin: Session = { ...validSession, user: { ...user, role: 'ADMIN' } };
      const storage = createTokenStorage({ now });

      storage.save(admin);

      expect(storage.load()).toEqual(admin);
    });

    it('returns null when nothing is saved', () => {
      expect(createTokenStorage({ now }).load()).toBeNull();
    });
  });

  describe('clear', () => {
    it('removes the saved session', () => {
      const storage = createTokenStorage({ now });
      storage.save(validSession);

      storage.clear();

      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
      expect(storage.load()).toBeNull();
    });

    it('leaves other keys alone', () => {
      localStorage.setItem('other', 'kept');
      const storage = createTokenStorage({ now });
      storage.save(validSession);

      storage.clear();

      expect(localStorage.getItem('other')).toBe('kept');
    });
  });

  describe('expiry', () => {
    it('keeps a session one second before its token expires', () => {
      const storage = createTokenStorage({ now });
      const session = sessionExpiringAt(new Date(NOW.getTime() + 1000));
      storage.save(session);

      expect(storage.load()).toEqual(session);
    });

    it.each([
      ['exactly at exp', NOW],
      ['an hour after exp', new Date(NOW.getTime() - 60 * 60 * 1000)],
    ])('drops and removes a session %s', (_label, expiry) => {
      const storage = createTokenStorage({ now });
      storage.save(sessionExpiringAt(expiry));

      expect(storage.load()).toBeNull();
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });

    it('uses the system clock by default', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
      const storage = createTokenStorage();
      storage.save(validSession);
      expect(storage.load()).toEqual(validSession);

      vi.setSystemTime(ONE_HOUR_LATER);
      expect(storage.load()).toBeNull();
    });
  });

  describe('corrupt or malformed entries are dropped and removed', () => {
    it.each([
      ['corrupt JSON', '{"token":'],
      ['a JSON array', '[]'],
      ['JSON null', 'null'],
      ['a string', '"token"'],
      ['no user', JSON.stringify({ token: validSession.token })],
      ['no token', JSON.stringify({ user })],
      ['an empty token', JSON.stringify({ token: '', user })],
      ['a numeric token', JSON.stringify({ token: 42, user })],
      ['an unknown role', JSON.stringify({ ...validSession, user: { ...user, role: 'ROOT' } })],
      [
        'a user without email',
        JSON.stringify({ ...validSession, user: { ...user, email: undefined } }),
      ],
      ['a user that is null', JSON.stringify({ token: validSession.token, user: null })],
      ['a malformed token', JSON.stringify({ token: 'not-a-jwt', user })],
      [
        'a token without exp',
        JSON.stringify({ token: makeToken({ sub: user.id, role: 'USER' }), user }),
      ],
    ])('%s', (_label, raw) => {
      localStorage.setItem(SESSION_STORAGE_KEY, raw);

      expect(createTokenStorage({ now }).load()).toBeNull();
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });
  });

  describe('storage that is unavailable or throws (private mode, quota)', () => {
    it('does not crash when getting the storage itself throws', () => {
      const storage = createTokenStorage({
        now,
        storage: () => {
          throw new DOMException('Access is denied for this document.', 'SecurityError');
        },
      });

      expect(() => {
        storage.save(validSession);
      }).not.toThrow();
      expect(storage.load()).toBeNull();
      expect(() => {
        storage.clear();
      }).not.toThrow();
    });

    it('does not crash when every storage method throws', () => {
      const storage = createTokenStorage({ now, storage: throwingStorage });

      expect(() => {
        storage.save(validSession);
      }).not.toThrow();
      expect(storage.load()).toBeNull();
      expect(() => {
        storage.clear();
      }).not.toThrow();
    });

    it('does not crash when only setItem throws (quota exceeded)', () => {
      const quotaFull = throwingStorage({
        getItem: () => null,
        removeItem: () => undefined,
        setItem: () => {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        },
      });
      const storage = createTokenStorage({ now, storage: () => quotaFull });

      expect(() => {
        storage.save(validSession);
      }).not.toThrow();
      expect(storage.load()).toBeNull();
    });

    it('still returns null for a corrupt entry when removing it throws', () => {
      const cannotRemove = throwingStorage({ getItem: () => '{"token":' });

      expect(createTokenStorage({ now, storage: () => cannotRemove }).load()).toBeNull();
    });
  });
});
