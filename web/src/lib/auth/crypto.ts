import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Zufälliges, URL-sicheres Token (256 Bit). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/**
 * Tokens werden nur gehasht gespeichert – ein DB-Leak verrät keine gültigen
 * Sitzungen. Ist SECRET gesetzt, wird mit HMAC-SHA256 gehasht (ein Wechsel des
 * SECRET meldet daher alle Sitzungen ab).
 */
export function sha256(s: string): string {
  const key = process.env.SECRET;
  if (key) return createHmac('sha256', key).update(s).digest('hex');
  // Ungeschlüsselter Fallback nur in Entwicklung/Tests (in Produktion startet der Server ohne SECRET nicht)
  if (process.env.NODE_ENV === 'production') throw new Error('SECRET ist nicht gesetzt');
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
