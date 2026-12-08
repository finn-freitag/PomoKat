import 'server-only';

import { env } from '../env';

/** Client-IP (hinter einem Reverse-Proxy aus X-Forwarded-For). */
export function clientIp(h: Headers): string {
  if (env.trustProxy) {
    const xff = h.get('x-forwarded-for');
    if (xff) return xff.split(',')[0].trim();
    const real = h.get('x-real-ip');
    if (real) return real.trim();
  }
  return '0.0.0.0';
}

/**
 * CSRF-Schutz für Route-Handler mit Cookie-Anmeldung: Bei schreibenden
 * Anfragen muss der Origin-Header zur eigenen Instanz passen.
 * (Server Actions prüfen das bereits selbst; Bearer-Token sind nicht betroffen.)
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    const o = new URL(origin);
    const allowed = new Set([new URL(env.baseUrl).host]);
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    if (host) allowed.add(host);
    for (const a of (process.env.ALLOWED_ORIGINS ?? '').split(',')) if (a.trim()) allowed.add(a.trim());
    return allowed.has(o.host);
  } catch {
    return false;
  }
}
