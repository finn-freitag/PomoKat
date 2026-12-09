import { randomBytes } from 'node:crypto';

import { sql } from 'drizzle-orm';

import { apiError, json, readUpload, withAuth } from '@/lib/api';
import { db } from '@/lib/db';
import { avatarKey, deletePhotoFile, savePhotoFile, sniffImage, stripMetadata } from '@/lib/storage';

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
  const up = await readUpload(req, MAX, 'Bild zu groß (max. 3 MB)');
  if (!up.ok) return apiError(up.error, up.status);
  const sniffed = sniffImage(up.bytes);
  if (!sniffed || sniffed === 'image/heic') return apiError('Nur JPEG, PNG oder WebP', 415);
  // Metadaten (u. a. GPS-Position aus EXIF) entfernen – Profilbilder sind öffentlich
  const clean = await stripMetadata(up.bytes, sniffed);
  if (!clean) return apiError('Bild konnte nicht gelesen werden', 415);
  const { bytes, mime } = clean;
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
