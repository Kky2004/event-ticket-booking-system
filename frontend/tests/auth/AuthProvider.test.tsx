import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/apiError';
import { ApiProvider } from '../../src/api/ApiProvider';
import { useApi } from '../../src/api/apiContext';
import { useAuth } from '../../src/auth/authContext';
import { AuthProvider, MAX_TIMER_DELAY_MS } from '../../src/auth/AuthProvider';
import { SESSION_STORAGE_KEY, createTokenStorage } from '../../src/auth/tokenStorage';
import { createUnauthorizedSignal } from '../../src/auth/unauthorizedSignal';
import type { UnauthorizedSignal } from '../../src/auth/unauthorizedSignal';
import { createFakeApi } from '../helpers/fakeApi';
import type { FakeApi } from '../helpers/fakeApi';
import { makeSession, makeUser } from '../helpers/sessions';

const NOW = new Date('2026-12-12T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

let api: FakeApi;
let signal: UnauthorizedSignal;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  api = createFakeApi();
  signal = createUnauthorizedSignal();
});

afterEach(() => {
  vi.useRealTimers();
});

function wrapper({ children }: { children: ReactNode }) {
  return (
    <ApiProvider api={api}>
      <AuthProvider storage={createTokenStorage()} unauthorized={signal}>
        {children}
      </AuthProvider>
    </ApiProvider>
  );
}

function renderAuth() {
  return renderHook(() => useAuth(), { wrapper });
}

function saveSession(session = makeSession()) {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

describe('createUnauthorizedSignal', () => {
  it('calls every listener on notify until it unsubscribes', () => {
    const signalUnderTest = createUnauthorizedSignal();
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribeFirst = signalUnderTest.subscribe(first);
    signalUnderTest.subscribe(second);

    signalUnderTest.notify();
    unsubscribeFirst();
    signalUnderTest.notify();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });
});

describe('useApi', () => {
  it('returns the Api from ApiProvider', () => {
    const { result } = renderHook(() => useApi(), {
      wrapper: ({ children }) => <ApiProvider api={api}>{children}</ApiProvider>,
    });

    expect(result.current).toBe(api);
  });

  it('throws a clear error outside ApiProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // React logs the throw

    expect(() => renderHook(() => useApi())).toThrow('useApi must be used inside ApiProvider');
  });
});

describe('AuthProvider and useAuth', () => {
  it('throws a clear error when useAuth is used outside AuthProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used inside AuthProvider');
  });

  it('renders its children', () => {
    render(<p>child content</p>, { wrapper });

    expect(screen.getByText('child content')).toBeInTheDocument();
  });

  describe('on load', () => {
    it('has no user when nothing is saved', () => {
      const { result } = renderAuth();

      expect(result.current.user).toBeNull();
      expect(result.current.endReason).toBeNull();
    });

    it('restores a valid saved session', () => {
      const session = saveSession();

      const { result } = renderAuth();

      expect(result.current.user).toEqual(session.user);
    });

    it('drops an expired saved session and removes it', () => {
      saveSession(makeSession(makeUser(), new Date(NOW.getTime() - 1000)));

      const { result } = renderAuth();

      expect(result.current.user).toBeNull();
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });
  });

  describe('login', () => {
    it('logs in through the API, saves the session and exposes the user', async () => {
      const session = makeSession(makeUser({ role: 'ADMIN', name: 'Admin' }));
      api.auth.login.mockResolvedValue(session);
      const { result } = renderAuth();

      let returned: unknown;
      await act(async () => {
        returned = await result.current.login({ email: 'admin@example.com', password: 'pw' });
      });

      expect(api.auth.login).toHaveBeenCalledWith({ email: 'admin@example.com', password: 'pw' });
      expect(returned).toEqual(session.user);
      expect(result.current.user).toEqual(session.user);
      expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? 'null')).toEqual(session);
    });

    it('rejects with the ApiError and stays logged out when the API refuses', async () => {
      const refused = new ApiError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
      api.auth.login.mockRejectedValue(refused);
      const { result } = renderAuth();

      let failure: unknown;
      await act(async () => {
        failure = await result.current
          .login({ email: 'asha@example.com', password: 'wrong' })
          .catch((error: unknown) => error);
      });

      expect(failure).toBe(refused);
      expect(result.current.user).toBeNull();
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });
  });

  describe('logout', () => {
    it('clears the saved session and the user, with no end reason', () => {
      saveSession();
      const { result } = renderAuth();

      act(() => {
        result.current.logout();
      });

      expect(result.current.user).toBeNull();
      expect(result.current.endReason).toBeNull();
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });

    it('cancels the expiry timer, so the old token never ends a session as expired', () => {
      saveSession(makeSession(makeUser(), new Date(NOW.getTime() + HOUR)));
      const { result } = renderAuth();

      act(() => {
        result.current.logout();
      });
      act(() => {
        vi.advanceTimersByTime(2 * HOUR);
      });

      expect(result.current.endReason).toBeNull();
    });
  });

  describe('401 from the API', () => {
    it('logs out with reason expired when the unauthorized signal fires', () => {
      saveSession();
      const { result } = renderAuth();

      act(() => {
        signal.notify();
      });

      expect(result.current.user).toBeNull();
      expect(result.current.endReason).toBe('expired');
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });

    it('ignores the signal when nobody is logged in', () => {
      const { result } = renderAuth();

      act(() => {
        signal.notify();
      });

      expect(result.current.endReason).toBeNull();
    });

    it('clears the end reason on the next login', async () => {
      saveSession();
      const session = makeSession();
      api.auth.login.mockResolvedValue(session);
      const { result } = renderAuth();
      act(() => {
        signal.notify();
      });

      await act(async () => {
        await result.current.login({ email: 'asha@example.com', password: 'pw' });
      });

      expect(result.current.endReason).toBeNull();
      expect(result.current.user).toEqual(session.user);
    });

    it('unsubscribes from the signal when unmounted', () => {
      const unsubscribe = vi.fn();
      const subscribe = vi.spyOn(signal, 'subscribe').mockReturnValue(unsubscribe);
      const { unmount } = renderAuth();

      unmount();

      expect(subscribe).toHaveBeenCalledTimes(1);
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });
  });

  describe('expiry timer', () => {
    it('logs out with reason expired exactly when the token expires', () => {
      saveSession(makeSession(makeUser(), new Date(NOW.getTime() + HOUR)));
      const { result } = renderAuth();

      act(() => {
        vi.advanceTimersByTime(HOUR - 1);
      });
      expect(result.current.user).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(result.current.user).toBeNull();
      expect(result.current.endReason).toBe('expired');
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });

    it('starts the timer for a session that logs in', async () => {
      api.auth.login.mockResolvedValue(makeSession(makeUser(), new Date(NOW.getTime() + HOUR)));
      const { result } = renderAuth();
      await act(async () => {
        await result.current.login({ email: 'asha@example.com', password: 'pw' });
      });

      act(() => {
        vi.advanceTimersByTime(HOUR);
      });

      expect(result.current.user).toBeNull();
      expect(result.current.endReason).toBe('expired');
    });

    it('never asks setTimeout for more than 2147483647 ms, and still logs out at exp', () => {
      const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
      saveSession(makeSession(makeUser(), new Date(NOW.getTime() + 31 * DAY)));
      const { result } = renderAuth();

      act(() => {
        vi.advanceTimersByTime(25 * DAY);
      });
      expect(result.current.user).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(6 * DAY - 1);
      });
      expect(result.current.user).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(result.current.user).toBeNull();

      const delays = setTimeoutSpy.mock.calls.map((call) => call[1] ?? 0);
      expect(delays.length).toBeGreaterThan(0);
      expect(Math.max(...delays)).toBeLessThanOrEqual(MAX_TIMER_DELAY_MS);
      expect(MAX_TIMER_DELAY_MS).toBe(2_147_483_647);
    });

    it('replaces the timer when another session logs in', async () => {
      saveSession(makeSession(makeUser(), new Date(NOW.getTime() + HOUR)));
      api.auth.login.mockResolvedValue(makeSession(makeUser(), new Date(NOW.getTime() + 3 * HOUR)));
      const { result } = renderAuth();
      await act(async () => {
        await result.current.login({ email: 'asha@example.com', password: 'pw' });
      });

      act(() => {
        vi.advanceTimersByTime(2 * HOUR);
      });

      expect(result.current.user).not.toBeNull();
      expect(result.current.endReason).toBeNull();
    });
  });
});
