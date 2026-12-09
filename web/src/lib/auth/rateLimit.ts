/**
 * Einfaches Rate-Limiting im Speicher (gleitendes Fenster).
 * Reicht für eine einzelne Instanz; bei mehreren Instanzen wäre ein
 * gemeinsamer Speicher (z. B. Postgres/Redis) nötig.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - arr[0])) / 1000) };
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 10000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return { ok: true, retryAfterSec: 0 };
}

/** Nur prüfen, ob das Limit erreicht ist (zählt nicht mit). */
export function rateCheck(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - arr[0])) / 1000) };
  return { ok: true, retryAfterSec: 0 };
}

/** Ein Ereignis (z. B. einen fehlgeschlagenen Login) zählen. */
export function rateRecord(key: string, windowMs: number) {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 10000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
}

export const LIMITS = {
  loginPerIp: { limit: 30, windowMs: 15 * 60_000 },
  /** Fehlversuche je Konto und IP (bremst Raten, sperrt die echte Inhaberin an anderer IP nicht aus) */
  loginPerAccount: { limit: 8, windowMs: 15 * 60_000 },
  /** Fehlversuche je Konto insgesamt (verteilte Angriffe über viele IPs) */
  loginPerAccountTotal: { limit: 50, windowMs: 60 * 60_000 },
  /** Mails, die ein angemeldeter Nutzer auslösen kann (E-Mail-Änderung) */
  mailPerUser: { limit: 5, windowMs: 60 * 60_000 },
  signupPerIp: { limit: 5, windowMs: 60 * 60_000 },
  mailPerIp: { limit: 5, windowMs: 60 * 60_000 },
  refreshPerIp: { limit: 120, windowMs: 15 * 60_000 },
};

/** Nur für Tests. */
export function resetRateLimits() {
  buckets.clear();
}
