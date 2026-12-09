import { randomBytes } from 'node:crypto';

import { sql } from 'drizzle-orm';

import { apiError, json, withAuth } from '@/lib/api';
import { db } from '@/lib/db';
import { avatarKey, deletePhotoFile, savePhotoFile, sniffImage } from '@/lib/storage';

const MAX = 3 * 1024 * 1024;

async function currentKey(userId: string) {
  const [u] = await db.execute<{ avatar_key: string | null }>(sql`SELECT avatar_key FROM users WHERE id = ${userId}`);
  return u?.avatar_key ?? null;
}

/**
 * Eigenes Profilbild setzen. Body: Bilddatei roh (die Web-Oberfläche verkleinert
 * es vorher auf 512 × 512 px) oder multipart/form-data mit Feld "file".
 */
export const PUT = withAuth(async (req, auth) => {
  if (Number(req.headers.get('content-length') ?? 0) > MAX + 10000) return apiError('Bild zu groß (max. 3 MB)', 413);
  let bytes: Uint8Array;
  if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
    const f = (await req.formData()).get('file');
    if (!(f instanceof Blob)) return apiError('Feld "file" fehlt', 400);
    bytes = new Uint8Array(await f.arrayBuffer());
  } else bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > MAX) return apiError('Bild zu groß (max. 3 MB)', 413);
  const mime = sniffImage(bytes);
  if (!mime || mime === 'image/heic') return apiError('Nur JPEG, PNG oder WebP', 415);
  const old = await currentKey(auth.user.id);
  const key = avatarKey(auth.user.id, randomBytes(6).toString('hex'), mime);
  await savePhotoFile(key, bytes, mime);
  await db.execute(sql`UPDATE users SET avatar_key = ${key}, updated_at = now() WHERE id = ${auth.user.id}`);
  if (old && old !== key) await deletePhotoFile(old).catch(() => {});
  return json({ ok: true, url: `/api/v1/avatars/${auth.user.id}?v=${key.slice(-16, -4)}` });
});

export const DELETE = withAuth(async (_req, auth) => {
  const old = await currentKey(auth.user.id);
  await db.execute(sql`UPDATE users SET avatar_key = NULL, updated_at = now() WHERE id = ${auth.user.id}`);
  if (old) await deletePhotoFile(old).catch(() => {});
  return json({ ok: true });
});
