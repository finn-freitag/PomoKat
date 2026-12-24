import 'server-only';

import { isIPv4, isIPv6 } from 'node:net';

import { env } from '../env';

/**
 * Kürzt eine IP-Adresse datensparsam für die Sitzungsanzeige (DSGVO Art. 5 Abs. 1 lit. c):
 * IPv4 auf /24 (letztes Oktett = 0), IPv6 auf /48 (nur erste 3 Gruppen).
 * Unbekannte Werte oder 0.0.0.0 werden nicht gespeichert (null).
 */
export function maskIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let ip = raw.trim().split('%')[0];
  if (!ip || ip === '0.0.0.0') return null;
  if (ip.toLowerCase().startsWith('::ffff:')) {
    const v4 = ip.slice(7);
    if (isIPv4(v4)) ip = v4;
  }
  if (isIPv4(ip)) {
    const p = ip.split('.');
    return `${p[0]}.${p[1]}.${p[2]}.0`;
  }
  if (isIPv6(ip)) {
    const lower = ip.toLowerCase();
    // Eingebettetes IPv4 am Ende in zwei 16-Bit-Gruppen umwandeln
    const lastColon = lower.lastIndexOf(':');
    let normalized = lower;
    if (lastColon !== -1 && isIPv4(lower.slice(lastColon + 1))) {
      const octets = lower.slice(lastColon + 1).split('.').map(Number);
      const hi = ((octets[0] << 8) | octets[1]).toString(16);
      const lo = ((octets[2] << 8) | octets[3]).toString(16);
      normalized = `${lower.slice(0, lastColon)}:${hi}:${lo}`;
    }
    const [head, tail] = normalized.split('::');
    const left = head ? head.split(':').filter(Boolean) : [];
    const right = tail !== undefined ? tail.split(':').filter(Boolean) : [];
    const missing = tail !== undefined ? Math.max(0, 8 - left.length - right.length) : 0;
    const full = [...left, ...Array<string>(missing).fill('0'), ...right];
    if (full.length !== 8) return null;
    const prefix = full.slice(0, 3).map((g) => g.replace(/^0+/, '') || '0');
    if (prefix.every((g) => g === '0')) return '::';
    return `${prefix.join(':')}::`;
  }
  return null;
}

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
