import 'server-only';

import { authFromRequest } from './auth/current';
import type { AuthContext } from './auth/sessions';

export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export const apiError = (error: string, status: number) => json({ error }, status);

/** Route-Handler mit Pflicht-Anmeldung (Bearer-Token der App oder Web-Cookie). */
export function withAuth<C>(fn: (req: Request, auth: AuthContext, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    const auth = await authFromRequest(req);
    if (!auth) return apiError('Nicht angemeldet', 401);
    try {
      return await fn(req, auth, ctx);
    } catch (e) {
      console.error('[PomoKat] API-Fehler', e);
      return apiError('Serverfehler', 500);
    }
  };
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}
