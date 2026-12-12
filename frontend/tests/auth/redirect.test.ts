import { describe, expect, it } from 'vitest';
import { ADMIN_HOME, DEFAULT_AFTER_LOGIN, homeFor, redirectTarget } from '../../src/auth/redirect';

const from = (pathname: unknown, search: unknown = '') => ({ from: { pathname, search } });

describe('homeFor', () => {
  it('is /admin/events for an ADMIN and /events for a USER', () => {
    expect(homeFor('ADMIN')).toBe(ADMIN_HOME);
    expect(ADMIN_HOME).toBe('/admin/events');
    expect(homeFor('USER')).toBe(DEFAULT_AFTER_LOGIN);
    expect(DEFAULT_AFTER_LOGIN).toBe('/events');
  });
});

describe('redirectTarget', () => {
  describe('for a USER (also the default)', () => {
    it.each([
      [undefined, '/events'],
      [from('/bookings', '?tab=past'), '/bookings?tab=past'],
      [from('/admin/events'), '/admin/events'],
      [from('//evil.example'), '/events'],
      [from('/login'), '/events'],
      [from('https://evil.example'), '/events'],
      [from(42), '/events'],
      [from('/events', 'name=x'), '/events'],
    ])('%o -> %s', (state, target) => {
      expect(redirectTarget(state, 'USER')).toBe(target);
      expect(redirectTarget(state)).toBe(target);
    });
  });

  describe('for an ADMIN', () => {
    it.each([
      [undefined, '/admin/events'],
      [from('/events', '?name=rock'), '/admin/events'],
      [from('/bookings'), '/admin/events'],
      [from('/events/'), '/admin/events'],
      [from('/bookings/'), '/admin/events'],
      [from('/login'), '/admin/events'],
      [from('//evil.example'), '/admin/events'],
      [from('/admin/events', '?x=1'), '/admin/events?x=1'],
      [from('/no/such/page'), '/no/such/page'],
    ])('%o -> %s', (state, target) => {
      expect(redirectTarget(state, 'ADMIN')).toBe(target);
    });
  });
});
