/*
 * Reads a JWT's payload in the browser, by hand (no library). The signature is NOT checked:
 * the server verifies every token; the client only uses the expiry to drop a stale session.
 */

import { isRecord } from '../lib/guards';

/** A base64url segment, optionally with trailing `=` padding. */
const BASE64URL_SEGMENT = /^[A-Za-z0-9_-]+={0,2}$/;

/**
 * Decodes a JWT payload: base64url with or without `=` padding, UTF-8 JSON.
 *
 * @param token - A compact JWT (`header.payload.signature`).
 * @returns The payload object, or null if the token is malformed or the payload is not a
 *   JSON object.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  const segment = parts[1];
  if (parts.length !== 3 || segment === undefined || !BASE64URL_SEGMENT.test(segment)) {
    return null;
  }
  try {
    const payload: unknown = JSON.parse(decodeBase64UrlUtf8(segment));
    return isRecord(payload) ? payload : null;
  } catch {
    return null; // invalid base64, invalid UTF-8 or invalid JSON
  }
}

/**
 * Reads a JWT's expiry (`exp`, seconds since the epoch).
 *
 * @param token - A compact JWT.
 * @returns When the token expires, or null if the token is malformed or `exp` is missing or
 *   not a finite number.
 */
export function readExpiry(token: string): Date | null {
  const exp = decodeJwtPayload(token)?.exp;
  return typeof exp === 'number' && Number.isFinite(exp) ? new Date(exp * 1000) : null;
}

/**
 * base64url (with or without padding) -> bytes -> UTF-8 text.
 *
 * @throws If the text is not valid base64 or the bytes are not valid UTF-8.
 */
function decodeBase64UrlUtf8(segment: string): string {
  const base64 = segment.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
