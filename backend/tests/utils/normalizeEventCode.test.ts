import { normalizeEventCode } from '../../src/utils/normalizeEventCode';

describe('normalizeEventCode', () => {
  it('trims surrounding whitespace and uppercases', () => {
    expect(normalizeEventCode('  rock-2027\t')).toBe('ROCK-2027');
  });

  it('leaves inner characters other than letters unchanged', () => {
    expect(normalizeEventCode('jazz fest_26')).toBe('JAZZ FEST_26');
  });

  it('returns an empty string for a code that is only whitespace', () => {
    expect(normalizeEventCode('   ')).toBe('');
  });
});
