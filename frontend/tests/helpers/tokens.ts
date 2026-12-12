/** Encodes bytes as base64url, optionally keeping the `=` padding. */
function base64Url(bytes: Buffer, padded: boolean): string {
  const url = bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  return padded ? url : url.replace(/=+$/, '');
}

/**
 * Builds a compact JWT with the given payload and a fake signature (the client never checks
 * signatures).
 *
 * @param payload - The claims, or raw payload bytes for malformed-payload tests.
 * @param options - `padded: true` keeps base64 `=` padding in the payload part.
 * @returns The token.
 */
export function makeToken(
  payload: Record<string, unknown> | Buffer,
  options: { padded?: boolean } = {},
): string {
  const header = base64Url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), false);
  const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(JSON.stringify(payload), 'utf8');
  return `${header}.${base64Url(bytes, options.padded ?? false)}.fake-signature`;
}

/** Seconds since the epoch for a Date, as JWT `exp` uses. */
export function toEpochSeconds(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}
