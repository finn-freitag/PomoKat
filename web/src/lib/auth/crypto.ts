import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Zufälliges, URL-sicheres Token (256 Bit). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Tokens werden nur gehasht gespeichert – ein DB-Leak verrät keine gültigen Sitzungen. */
export function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

export function hmac(secret: string, s: string): string {
  return createHmac('sha256', secret).update(s).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
