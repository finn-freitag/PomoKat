import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { isUuid } from '@pomokat/shared';
import { readUpload } from '@/lib/api';
import { authFromRequest } from '@/lib/auth/current';
import { db, withWriteTx } from '@/lib/db';
import { canEdit, canRead, treeRole } from '@/lib/data/access';
import { isPhotoPublic } from '@/lib/data/public';
import { fitsStorage, STORAGE_FULL_STATUS, storageFullMessage, withStorageLock } from '@/lib/data/storageLimit';
import { env } from '@/lib/env';
import { deletePhotoFile, FILE_RESPONSE_CSP, photoKey, readPhotoFile, savePhotoFile, sniffImage, stripMetadata } from '@/lib/storage';

type Ctx = { params: Promise<{ id: string }> };

async function loadPhoto(id: string) {
  const rows = await db.execute<{ id: string; tree_id: string; owner_id: string; file_key: string | null; file_mime: string | null; deleted_at: string | null }>(
    sql`SELECT id, tree_id, owner_id, file_key, file_mime, deleted_at FROM photos WHERE id = ${id}`,
  );
  return rows[0] ?? null;
}

/** Foto ausliefern: mit Lesezugriff oder wenn es öffentlich freigegeben ist. */
export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new NextResponse('Nicht gefunden', { status: 404 });
  const p = await loadPhoto(id);
  if (!p || p.deleted_at || !p.file_key) return new NextResponse('Nicht gefunden', { status: 404 });
  const auth = await authFromRequest(req);
  let allowed = false;
  let isPublic = false;
  if (auth) allowed = canRead(await treeRole(db, auth.user.id, p.tree_id));
  if (!allowed) {
    isPublic = await isPhotoPublic(p.id);
    allowed = isPublic;
  }
  if (!allowed) return new NextResponse('Nicht gefunden', { status: 404 });
  const data = await readPhotoFile(p.file_key);
  if (!data) return new NextResponse('Datei fehlt', { status: 404 });
  return new NextResponse(Buffer.from(data), {
    headers: {
      'Content-Type': p.file_mime ?? 'image/jpeg',
      'Cache-Control': isPublic ? 'public, max-age=3600' : 'private, max-age=86400',
      'Content-Disposition': 'inline',
      'Content-Security-Policy': FILE_RESPONSE_CSP,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * Fotodatei hochladen (App: nach dem Sync der Foto-Zeile; Web: direkt nach dem Anlegen).
 * Body: Bilddatei roh oder multipart/form-data mit Feld "file".
 */
export async function PUT(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Ungültige ID' }, { status: 400 });
  const auth = await authFromRequest(req);
  if (!auth) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
  const p = await loadPhoto(id);
  if (!p) return NextResponse.json({ error: 'Foto unbekannt – zuerst synchronisieren' }, { status: 404 });
  if (p.deleted_at) return NextResponse.json({ error: 'Foto gelöscht' }, { status: 410 });
  if (!canEdit(await treeRole(db, auth.user.id, p.tree_id))) return NextResponse.json({ error: 'Keine Berechtigung' }, { status: 403 });

  const storageFull = () => NextResponse.json({ error: storageFullMessage(p.owner_id === auth.user.id) }, { status: STORAGE_FULL_STATUS });
  // Schon voll: ablehnen, bevor die Datei gelesen und verarbeitet wird
  if (!(await fitsStorage(p.owner_id, 1, p.id))) return storageFull();

  const max = env.maxUploadMb * 1024 * 1024;
  const tooLarge = `Datei zu groß (max. ${env.maxUploadMb} MB)`;
  const up = await readUpload(req, max, tooLarge);
  if (!up.ok) return NextResponse.json({ error: up.error }, { status: up.status });
  const sniffed = sniffImage(up.bytes);
  if (!sniffed) return NextResponse.json({ error: 'Nur JPEG, PNG, WebP oder HEIC' }, { status: 415 });
  // Metadaten (u. a. GPS-Position aus EXIF) entfernen – Fotos können öffentlich sein
  const clean = await stripMetadata(up.bytes, sniffed);
  if (!clean) return NextResponse.json({ error: sniffed === 'image/heic' ? 'HEIC wird nicht unterstützt – bitte als JPEG hochladen' : 'Bild konnte nicht gelesen werden' }, { status: 415 });
  const { bytes, mime } = clean;

  const key = photoKey(p.owner_id, p.id, mime);
  const saved = await withStorageLock(p.owner_id, async () => {
    if (!(await fitsStorage(p.owner_id, bytes.length, p.id))) return false;
    await savePhotoFile(key, bytes, mime);
    if (p.file_key && p.file_key !== key) await deletePhotoFile(p.file_key).catch(() => {});
    await withWriteTx((tx) =>
      tx.execute(sql`UPDATE photos SET file_key = ${key}, file_mime = ${mime}, file_size = ${bytes.length}, server_seq = nextval('sync_seq') WHERE id = ${id}`),
    );
    return true;
  });
  if (!saved) return storageFull();
  return NextResponse.json({ ok: true, size: bytes.length });
}
