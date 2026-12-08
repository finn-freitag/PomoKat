import 'server-only';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

import { env } from '../env';
import { sameOrigin } from './request';
import { authenticateToken, type AuthContext } from './sessions';

export const SESSION_COOKIE = env.secure ? '__Host-pk_session' : 'pk_session';

/** Aktuelle Web-Sitzung (einmal pro Request ermittelt). */
export const getAuth = cache(async (): Promise<AuthContext | null> => {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return authenticateToken(token, 'web');
});

export async function getUser() {
  return (await getAuth())?.user ?? null;
}

/** Für geschützte Seiten: ohne Anmeldung zur Login-Seite. */
export async function requireAuth(): Promise<AuthContext> {
  const a = await getAuth();
  if (!a) {
    const h = await headers();
    const path = h.get('x-pk-path') ?? '/app';
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }
  return a;
}

export async function requireUser() {
  return (await requireAuth()).user;
}

export async function setSessionCookie(token: string, expires: Date) {
  const c = await cookies();
  c.set(SESSION_COOKIE, token, { httpOnly: true, secure: env.secure, sameSite: 'lax', path: '/', expires });
}

export async function clearSessionCookie() {
  const c = await cookies();
  c.delete(SESSION_COOKIE);
}

/**
 * Anmeldung für API-Route-Handler: Bearer-Token (App) oder Cookie (Web).
 * Bei Cookie-Anmeldung und schreibenden Methoden wird der Origin geprüft (CSRF).
 */
export async function authFromRequest(req: Request): Promise<AuthContext | null> {
  const authz = req.headers.get('authorization');
  if (authz?.toLowerCase().startsWith('bearer ')) {
    return authenticateToken(authz.slice(7).trim(), 'app');
  }
  const a = await getAuth();
  if (!a) return null;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !sameOrigin(req)) return null;
  return a;
}
