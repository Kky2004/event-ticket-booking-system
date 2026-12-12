/*
 * Reads a JWT's payload in the browser, by hand (no library). The signature is NOT checked:
 * the server verifies every token; the client only uses the expiry to drop a stale session.
 */

/**
 * Decodes a JWT payload: base64url with or without `=` padding, UTF-8 JSON.
 *
 * @param token - A compact JWT (`header.payload.signature`).
 * @returns The payload object, or null if the token is malformed or the payload is not a
 *   JSON object.
 */
export function decodeJwtPayload(_token: string): Record<string, unknown> | null {
  throw new Error('Not implemented');
}

/**
 * Reads a JWT's expiry (`exp`, seconds since the epoch).
 *
 * @param token - A compact JWT.
 * @returns When the token expires, or null if the token is malformed or `exp` is missing or
 *   not a finite number.
 */
export function readExpiry(_token: string): Date | null {
  throw new Error('Not implemented');
}
