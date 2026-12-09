import 'server-only';

import { sql } from 'drizzle-orm';

import { db } from '../db';
import { deletePhotoFile, hasImageMetadata, mimeFromKey, photoKey, readPhotoFile, savePhotoFile, stripMetadata } from '../storage';

/**
 * Dateien gelöschter Fotos (auch per App-Sync oder durch Löschen des Baums)
 * aus dem Speicher entfernen und file_key leeren. Idempotent.
 */
export async function purgeDeletedPhotoFiles(batch = 500): Promise<number> {
  let total = 0;
  for (;;) {
    const rows = await db.execute<{ id: string; file_key: string }>(
      sql`SELECT id, file_key FROM photos WHERE deleted_at IS NOT NULL AND file_key IS NOT NULL LIMIT ${batch}`,
    );
    if (!rows.length) return total;
    for (const r of rows) {
      try {
        await deletePhotoFile(r.file_key);
      } catch (e) {
        console.warn('[PomoKat] Fotodatei konnte nicht gelöscht werden', r.file_key, (e as Error).message);
        return total; // Speicher nicht erreichbar – beim nächsten Lauf erneut
      }
      await db.execute(sql`UPDATE photos SET file_key = NULL WHERE id = ${r.id} AND file_key = ${r.file_key}`);
      total++;
    }
    if (rows.length < batch) return total;
  }
}

let purgeRunning: Promise<unknown> | null = null;
/** Im Hintergrund aufräumen (nach Löschungen), ohne die Anfrage aufzuhalten. */
export function schedulePhotoPurge() {
  purgeRunning ??= purgeDeletedPhotoFiles()
    .catch((e) => console.warn('[PomoKat] Aufräumen gelöschter Fotos fehlgeschlagen', e))
    .finally(() => (purgeRunning = null));
}

/**
 * Einmalige Bereinigung: Metadaten (EXIF/GPS, XMP, IPTC) aus allen bereits
 * gespeicherten Fotos und Profilbildern entfernen. Dateien ohne Metadaten
 * bleiben unverändert (kein erneutes Komprimieren). HEIC-Dateien, die sich
 * nicht dekodieren lassen, werden übersprungen und gemeldet.
 */
export async function stripStoredPhotoMetadata(log: (msg: string) => void = console.log): Promise<{ cleaned: number; skipped: number; failed: number }> {
  const stats = { cleaned: 0, skipped: 0, failed: 0 };
  const photos = await db.execute<{ id: string; owner_id: string; file_key: string; file_mime: string | null }>(
    sql`SELECT id, owner_id, file_key, file_mime FROM photos WHERE file_key IS NOT NULL AND deleted_at IS NULL ORDER BY created_at`,
  );
  for (const p of photos) {
    const r = await cleanFile(p.file_key, p.file_mime ?? mimeFromKey(p.file_key));
    if (r === 'skipped') stats.skipped++;
    else if (r === 'failed') {
      stats.failed++;
      log(`[PomoKat] Foto ${p.id}: Metadaten konnten nicht entfernt werden (${p.file_key}).`);
    } else {
      // Format kann sich ändern (HEIC → JPEG): neuer Schlüssel
      const key = r.mime === (p.file_mime ?? mimeFromKey(p.file_key)) ? p.file_key : photoKey(p.owner_id, p.id, r.mime);
      await savePhotoFile(key, r.bytes, r.mime);
      await db.execute(sql`UPDATE photos SET file_key = ${key}, file_mime = ${r.mime}, file_size = ${r.bytes.length} WHERE id = ${p.id}`);
      if (key !== p.file_key) await deletePhotoFile(p.file_key).catch(() => {});
      stats.cleaned++;
    }
  }
  const avatars = await db.execute<{ id: string; avatar_key: string }>(sql`SELECT id, avatar_key FROM users WHERE avatar_key IS NOT NULL`);
  for (const u of avatars) {
    const mime = mimeFromKey(u.avatar_key);
    const r = await cleanFile(u.avatar_key, mime);
    if (r === 'skipped') stats.skipped++;
    else if (r === 'failed') {
      stats.failed++;
      log(`[PomoKat] Profilbild von ${u.id}: Metadaten konnten nicht entfernt werden.`);
    } else if (r.mime === mime) {
      await savePhotoFile(u.avatar_key, r.bytes, r.mime);
      stats.cleaned++;
    } else stats.failed++;
  }
  return stats;
}

async function cleanFile(key: string, mime: string): Promise<'skipped' | 'failed' | { bytes: Uint8Array; mime: string }> {
  const data = await readPhotoFile(key);
  if (!data) return 'skipped'; // Datei fehlt
  try {
    if (!(await hasImageMetadata(data))) return 'skipped';
  } catch {
    return 'failed'; // nicht dekodierbar (z. B. HEIC ohne Decoder)
  }
  return (await stripMetadata(data, mime)) ?? 'failed';
}
