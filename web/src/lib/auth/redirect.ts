import { env } from '../env';

/**
 * Nur Weiterleitungen innerhalb der eigenen Instanz zulassen (kein Open
 * Redirect). Backslashes und Steuerzeichen werden abgelehnt, weil Browser sie
 * beim URL-Parsen umdeuten (`/\evil.example` → `//evil.example`) bzw. entfernen.
 */
export function safeNext(n: string | undefined | null, fallback = '/app'): string {
  if (!n || n.length > 2000 || !n.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(n)) return fallback;
  try {
    const base = new URL(env.baseUrl);
    const u = new URL(n, base);
    if (u.origin !== base.origin) return fallback;
    const out = u.pathname + u.search + u.hash;
    return out.startsWith('//') ? fallback : out;
  } catch {
    return fallback;
  }
}
