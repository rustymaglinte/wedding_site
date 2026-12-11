import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Minimal tamper-proof token: `base64url(json payload).base64url(hmac-sha256)`.
 * Used for the short-lived guest invite cookie. The payload is readable by the
 * client, so never put secrets in it, only identifiers.
 */

interface Envelope<T> {
  data: T;
  /** Expiry, seconds since epoch. */
  exp: number;
}

function sign(body: string, secret: string): string {
  return createHmac('sha256', secret).update(body).digest('base64url');
}

export function createSignedToken<T>(
  data: T,
  secret: string,
  ttlSeconds: number,
  now = Date.now(),
): string {
  const envelope: Envelope<T> = { data, exp: Math.floor(now / 1000) + ttlSeconds };
  const body = Buffer.from(JSON.stringify(envelope)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

/** Returns the payload, or null if the token is malformed, tampered with, or expired. */
export function verifySignedToken<T>(token: string, secret: string, now = Date.now()): T | null {
  const [body, signature, ...rest] = token.split('.');
  if (!body || !signature || rest.length > 0) return null;

  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const envelope = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Envelope<T>;
    if (typeof envelope.exp !== 'number' || envelope.exp * 1000 <= now) return null;
    return envelope.data;
  } catch {
    return null;
  }
}
