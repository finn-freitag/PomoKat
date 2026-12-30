import 'server-only';

import { sql } from 'drizzle-orm';

import { db } from '../db';
import { env } from '../env';

/**
 * Speicherlimit je Konto (STORAGE_LIMIT_GB). Gezählt werden die gespeicherten
 * Fotos auf den eigenen Bäumen, auch wenn eine Person mit Freigabe sie hochlädt.
 * Gelöschte Fotos zählen sofort nicht mehr.
 */

/** HTTP-Status bei vollem Speicher. Bewusst nicht 413: Das behandelt die App als endgültig, hier darf sie es später erneut versuchen. */
export const STORAGE_FULL_STATUS = 507;

/** Belegter Speicher in Bytes; `exceptPhotoId` lässt ein Foto aus, das gerade ersetzt wird. */
export async function storageUsed(ownerId: string, exceptPhotoId?: string): Promise<number> {
  const [r] = await db.execute<{ bytes: number }>(
    sql`SELECT COALESCE(SUM(file_size), 0)::bigint AS bytes FROM photos
        WHERE owner_id = ${ownerId} AND deleted_at IS NULL AND file_key IS NOT NULL ${exceptPhotoId ? sql`AND id <> ${exceptPhotoId}` : sql``}`,
  );
  return Number(r.bytes);
}

/** Passen `bytes` zusätzliche Bytes noch in das Limit? (Limit 0 = unbegrenzt) */
export async function fitsStorage(ownerId: string, bytes: number, exceptPhotoId?: string): Promise<boolean> {
  if (!env.storageLimitBytes) return true;
  return (await storageUsed(ownerId, exceptPhotoId)) + bytes <= env.storageLimitBytes;
}

export function storageFullMessage(isOwner: boolean): string {
  const limit = fmtBytes(env.storageLimitBytes);
  return isOwner ? `Speicher voll (${limit}). Bitte zuerst Fotos löschen.` : `Der Speicher des Kontos, dem dieser Baum gehört, ist voll (${limit}).`;
}

export function fmtBytes(n: number): string {
  const [v, unit] = n >= 1024 ** 3 ? [n / 1024 ** 3, 'GB'] : [n / 1024 ** 2, 'MB'];
  return `${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${unit}`;
}

const queues = new Map<string, Promise<unknown>>();

/**
 * Prüfen und Speichern je Konto nacheinander ausführen, damit gleichzeitige
 * Uploads das Limit nicht gemeinsam überschreiten. Wie das Rate-Limiting im
 * Speicher des Prozesses, reicht also für eine einzelne Instanz.
 */
export async function withStorageLock<T>(ownerId: string, fn: () => Promise<T>): Promise<T> {
  const run = (queues.get(ownerId) ?? Promise.resolve()).then(fn);
  const tail = run.catch(() => {});
  queues.set(ownerId, tail);
  try {
    return await run;
  } finally {
    if (queues.get(ownerId) === tail) queues.delete(ownerId);
  }
}
