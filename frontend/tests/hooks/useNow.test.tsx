import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NOW_REFRESH_MS, useNow } from '../../src/hooks/useNow';

const START = new Date('2026-12-20T13:59:45.000Z');

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(START);
  });

  it('refreshes every 30 seconds', () => {
    expect(NOW_REFRESH_MS).toBe(30_000);
  });

  it('returns the current time', () => {
    const { result } = renderHook(() => useNow());

    expect(result.current).toEqual(START);
  });

  it('gives the new time after each interval, not before', () => {
    const { result } = renderHook(() => useNow());

    act(() => {
      vi.advanceTimersByTime(NOW_REFRESH_MS - 1);
    });
    expect(result.current).toEqual(START);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toEqual(new Date(START.getTime() + NOW_REFRESH_MS));

    act(() => {
      vi.advanceTimersByTime(NOW_REFRESH_MS);
    });
    expect(result.current).toEqual(new Date(START.getTime() + 2 * NOW_REFRESH_MS));
  });

  it('accepts another interval', () => {
    const { result } = renderHook(() => useNow(1000));

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current).toEqual(new Date(START.getTime() + 1000));
  });

  it('stops its timer on unmount', () => {
    const { unmount } = renderHook(() => useNow());
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
