import { describe, expect, it } from 'vitest';
import { CURRENCY, formatPrice, totalPrice } from '../../src/lib/money';

describe('totalPrice', () => {
  it('multiplies in integer cents: 19.99 x 3 = 59.97 exactly', () => {
    expect(totalPrice(19.99, 3)).toBe(59.97);
  });

  it('has no floating-point error for 0.10 x 3 (plain JS gives 0.30000000000000004)', () => {
    expect(0.1 * 3).not.toBe(0.3); // the bug this function avoids
    expect(totalPrice(0.1, 3)).toBe(0.3);
  });

  it('handles whole prices, one ticket and a free event', () => {
    expect(totalPrice(500, 4)).toBe(2000);
    expect(totalPrice(24.5, 1)).toBe(24.5);
    expect(totalPrice(0, 5)).toBe(0);
  });

  it('stays exact at the largest price the API allows (99999999.99)', () => {
    expect(totalPrice(99_999_999.99, 2)).toBe(199_999_999.98);
  });
});

describe('formatPrice', () => {
  it('uses one CURRENCY constant, INR', () => {
    expect(CURRENCY).toBe('INR');
  });

  it('formats rupees with 2 decimals and Indian digit grouping', () => {
    expect(formatPrice(1234.5)).toBe('₹1,234.50');
    expect(formatPrice(123456.7)).toBe('₹1,23,456.70');
    expect(formatPrice(0)).toBe('₹0.00');
  });

  it('formats a computed total without float noise', () => {
    expect(formatPrice(totalPrice(19.99, 3))).toBe('₹59.97');
  });
});
