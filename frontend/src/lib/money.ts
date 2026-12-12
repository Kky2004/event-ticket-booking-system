/** ISO 4217 code of the currency every price is shown in. Change it here only. */
export const CURRENCY = 'INR';

/** Locale used to format prices (digit grouping, symbol placement). */
export const PRICE_LOCALE = 'en-IN';

/**
 * Total price of a booking: ticket price × tickets, computed in integer cents so the result
 * has no floating-point error (19.99 × 3 = 59.97).
 *
 * @param ticketPrice - Price of one ticket, with at most 2 decimals (as the API sends it).
 * @param tickets - Number of tickets, a whole number.
 * @returns The total, with at most 2 decimals.
 */
export function totalPrice(_ticketPrice: number, _tickets: number): number {
  throw new Error('Not implemented');
}

/**
 * Formats an amount in {@link CURRENCY} for display, always with 2 decimals.
 *
 * @param amount - The amount, e.g. 1234.5.
 * @returns The formatted price, e.g. "₹1,234.50".
 */
export function formatPrice(_amount: number): string {
  throw new Error('Not implemented');
}
