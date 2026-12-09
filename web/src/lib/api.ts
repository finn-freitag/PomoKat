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

/**
 * Liest den Body mit hartem Größenlimit, ohne ihn vorher komplett in den
 * Speicher zu laden (auch bei Transfer-Encoding: chunked ohne Content-Length).
 * null = zu groß (die Übertragung wird abgebrochen).
 */
export async function readBodyLimited(req: Request, max: number): Promise<Uint8Array | null> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > max) return null;
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

export type UploadResult = { ok: true; bytes: Uint8Array } | { ok: false; status: 400 | 413; error: string };

/**
 * Datei-Upload lesen: Bilddatei roh im Body oder multipart/form-data mit Feld
 * "file". Beides wird nur bis zum Limit gelesen (Multipart mit kleinem
 * Zuschlag für die Rahmendaten).
 */
export async function readUpload(req: Request, max: number, tooLarge: string): Promise<UploadResult> {
  const ct = req.headers.get('content-type') ?? '';
  const multipart = ct.startsWith('multipart/form-data');
  const raw = await readBodyLimited(req, multipart ? max + 64 * 1024 : max);
  if (!raw) return { ok: false, status: 413, error: tooLarge };
  if (!multipart) return { ok: true, bytes: raw };
  let f: FormDataEntryValue | null;
  try {
    f = (await new Response(new Blob([raw as Uint8Array<ArrayBuffer>]), { headers: { 'content-type': ct } }).formData()).get('file');
  } catch {
    return { ok: false, status: 400, error: 'Ungültige multipart-Daten' };
  }
  if (!(f instanceof Blob)) return { ok: false, status: 400, error: 'Feld "file" fehlt' };
  if (f.size > max) return { ok: false, status: 413, error: tooLarge };
  return { ok: true, bytes: new Uint8Array(await f.arrayBuffer()) };
}
