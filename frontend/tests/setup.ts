import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

/**
 * Tests run in a fixed time zone, independent of the machine: India Standard Time (UTC+05:30,
 * no daylight saving), so "local day" conversions are visibly different from UTC.
 */
export const TEST_TIME_ZONE = 'Asia/Kolkata';
const TEST_UTC_OFFSET_MINUTES = -330; // getTimezoneOffset() is UTC minus local time

process.env.TZ = TEST_TIME_ZONE;
if (new Date(Date.UTC(2026, 0, 1)).getTimezoneOffset() !== TEST_UTC_OFFSET_MINUTES) {
  throw new Error(`Tests must run in ${TEST_TIME_ZONE}; setting process.env.TZ had no effect`);
}

// Vitest globals are off, so Testing Library cannot register its own cleanup.
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});
