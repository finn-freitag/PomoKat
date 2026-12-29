/**
 * Einfaches Rate-Limiting im Speicher (gleitendes Fenster).
 * Reicht für eine einzelne Instanz; bei mehreren Instanzen wäre ein
 * gemeinsamer Speicher (z. B. Postgres/Redis) nötig.
 * Abgelaufene Einträge (inkl. IP-Schlüsseln) werden regelmäßig geleert.
 */
const buckets = new Map<string, { times: number[]; windowMs: number }>();

function sweepExpired(now = Date.now()) {
  for (const [k, b] of buckets) {
    if (!b.times.some((t) => now - t < b.windowMs)) buckets.delete(k);
  }
}

// Alle 30 Minuten abgelaufene Rate-Limit-Einträge (inkl. IPs) aus dem Speicher entfernen
if (typeof setInterval === 'function') {
  setInterval(() => sweepExpired(), 30 * 60_000).unref?.();
}

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = buckets.get(key)?.times ?? [];
  const arr = prev.filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, { times: arr, windowMs });
    return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - arr[0])) / 1000) };
  }
  arr.push(now);
  buckets.set(key, { times: arr, windowMs });
  if (buckets.size > 10000) sweepExpired(now);
  return { ok: true, retryAfterSec: 0 };
}

/** Nur prüfen, ob das Limit erreicht ist (zählt nicht mit). */
export function rateCheck(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = buckets.get(key)?.times ?? [];
  const arr = prev.filter((t) => now - t < windowMs);
  if (arr.length === 0) buckets.delete(key);
  if (arr.length >= limit) return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - arr[0])) / 1000) };
  return { ok: true, retryAfterSec: 0 };
}

/** Ein Ereignis (z. B. einen fehlgeschlagenen Login) zählen. */
export function rateRecord(key: string, windowMs: number) {
  const now = Date.now();
  const prev = buckets.get(key)?.times ?? [];
  const arr = prev.filter((t) => now - t < windowMs);
  arr.push(now);
  buckets.set(key, { times: arr, windowMs });
  if (buckets.size > 10000) sweepExpired(now);
}

export const LIMITS = {
  loginPerIp: { limit: 30, windowMs: 15 * 60_000 },
  /** Fehlversuche je Konto und IP (bremst Raten, sperrt die echte Inhaberin an anderer IP nicht aus) */
  loginPerAccount: { limit: 8, windowMs: 15 * 60_000 },
  /** Fehlversuche je Konto insgesamt (verteilte Angriffe über viele IPs) */
  loginPerAccountTotal: { limit: 50, windowMs: 60 * 60_000 },
  /** Mails, die ein angemeldeter Nutzer auslösen kann (E-Mail-Änderung) */
  mailPerUser: { limit: 5, windowMs: 60 * 60_000 },
  /** Meldungen angemeldeter Personen je Konto */
  reportPerUser: { limit: 10, windowMs: 60 * 60_000 },
  /** Meldungen ohne Anmeldung: je IP und für die ganze Instanz (viele IPs sollen das Postfach nicht fluten) */
  reportPerIp: { limit: 3, windowMs: 60 * 60_000 },
  reportGuestsTotal: { limit: 20, windowMs: 6 * 60 * 60_000 },
  signupPerIp: { limit: 5, windowMs: 60 * 60_000 },
  mailPerIp: { limit: 5, windowMs: 60 * 60_000 },
  refreshPerIp: { limit: 120, windowMs: 15 * 60_000 },
};

/** Nur für Tests. */
export function resetRateLimits() {
  buckets.clear();
}
