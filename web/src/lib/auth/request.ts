import 'server-only';

import { env } from '../env';

/**
 * Client-IP hinter Reverse-Proxys: Jeder Proxy hängt die Adresse seines
 * Gegenübers rechts an X-Forwarded-For an. Vertrauenswürdig ist daher nur der
 * Eintrag an Position `hops` von rechts – alles links davon kann der Client
 * frei setzen (z. B. um Rate-Limits zu umgehen).
 */
export function clientIpFrom(h: Headers, hops: number): string {
  if (hops <= 0) return '0.0.0.0';
  const xff = h.get('x-forwarded-for');
  if (xff) {
    const parts = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length) return parts[Math.max(0, parts.length - hops)].slice(0, 64);
  }
  const real = h.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  return '0.0.0.0';
}

/** Client-IP gemäß TRUST_PROXY_HOPS. */
export function clientIp(h: Headers): string {
  return clientIpFrom(h, env.trustProxyHops);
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
