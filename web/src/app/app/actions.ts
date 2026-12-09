'use server';

import { sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';

import { MEADOW_COLORS, pointInPolygon, type LatLng, type LogType, type PushChange, type SyncTable } from '@pomokat/shared';
import { db } from '@/lib/db';
import { canEdit, meadowRole, meadowVisibleSql, treeRole } from '@/lib/data/access';
import { currentActor } from '@/lib/data/actor';
import { MutationError, mutate } from '@/lib/data/mutate';
import { uuid } from '@/lib/ids';
import { deletePhotoFile } from '@/lib/storage';

export type ActionResult = { ok: boolean; id?: string; ids?: string[]; error?: string };

const now = () => new Date().toISOString();

async function run(changes: PushChange[]): Promise<ActionResult> {
  try {
    const actor = await currentActor();
    await mutate(actor, ...changes);
    revalidatePath('/app', 'layout');
    return { ok: true, ids: changes.map((c) => c.id) };
  } catch (e) {
    if (e instanceof MutationError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: 'Speichern fehlgeschlagen.' };
  }
}

function change(table: SyncTable, id: string, fields: Record<string, unknown>): PushChange {
  return { table, id, fields: { ...fields, updated_at: now() } };
}

/** Allgemeines Ändern eines Datensatzes (Rechte und Felder prüft mutate). */
export async function updateRecord(table: SyncTable, id: string, fields: Record<string, unknown>): Promise<ActionResult> {
  return run([change(table, id, fields)]);
}

export async function deleteRecord(table: SyncTable, id: string): Promise<ActionResult> {
  const r = await run([change(table, id, { deleted_at: now() })]);
  if (r.ok && table === 'photos') {
    const rows = await db.execute<{ file_key: string | null }>(sql`SELECT file_key FROM photos WHERE id = ${id}`);
    if (rows[0]?.file_key) await deletePhotoFile(rows[0].file_key).catch(() => {});
  }
  return r;
}

export async function deleteRecords(table: SyncTable, ids: string[]): Promise<ActionResult> {
  return run(ids.map((id) => change(table, id, { deleted_at: now() })));
}

// ───────── Flächen ─────────

export async function createMeadow(polygon: LatLng[], name?: string): Promise<ActionResult> {
  const actor = await currentActor();
  const [{ c }] = await db.execute<{ c: number }>(sql`SELECT COUNT(*)::int AS c FROM meadows WHERE owner_id = ${actor.id}`);
  const id = uuid();
  const ts = now();
  const changes: PushChange[] = [
    { table: 'meadows', id, fields: { name: name?.trim() || `Wiese ${c + 1}`, polygon, color: MEADOW_COLORS[c % MEADOW_COLORS.length], visibility: null, self_pick: 0, created_at: ts, updated_at: ts } },
  ];
  // Eigene Bäume ohne Fläche, die im Umriss liegen, automatisch zuordnen
  if (polygon.length >= 3) {
    const loose = await db.execute<{ id: string; lat: number; lng: number }>(
      sql`SELECT id, lat, lng FROM trees WHERE owner_id = ${actor.id} AND meadow_id IS NULL AND lat IS NOT NULL AND deleted_at IS NULL`,
    );
    for (const t of loose) if (pointInPolygon(t, polygon)) changes.push(change('trees', t.id, { meadow_id: id }));
  }
  const r = await run(changes);
  return r.ok ? { ok: true, id } : r;
}

// ───────── Bäume ─────────

/** Neuer Baum: Fläche per Punkt-in-Polygon, fortlaufende Nummer pro Fläche. */
export async function createTree(data: { lat?: number | null; lng?: number | null; meadow_id?: string | null; position_source?: 'gps' | 'manual' | null }): Promise<ActionResult> {
  const actor = await currentActor();
  let meadowId = data.meadow_id ?? null;
  if (!meadowId && data.lat != null && data.lng != null) {
    const meadows = await db.execute<{ id: string; polygon: LatLng[]; role: string }>(sql`
      SELECT m.id, m.polygon, CASE WHEN m.owner_id = ${actor.id} THEN 'owner' ELSE (SELECT s.role FROM shares s WHERE s.target_user_id = ${actor.id} AND s.scope = 'meadow' AND s.scope_id = m.id LIMIT 1) END AS role
      FROM meadows m WHERE m.deleted_at IS NULL AND ${meadowVisibleSql(actor.id)}`);
    meadowId = meadows.find((m) => canEdit(m.role as 'edit') && m.polygon.length >= 3 && pointInPolygon({ lat: data.lat!, lng: data.lng! }, m.polygon))?.id ?? null;
  }
  const [{ c }] = await db.execute<{ c: number }>(
    meadowId ? sql`SELECT COUNT(*)::int AS c FROM trees WHERE meadow_id = ${meadowId}` : sql`SELECT COUNT(*)::int AS c FROM trees WHERE meadow_id IS NULL AND owner_id = ${actor.id}`,
  );
  const id = uuid();
  const ts = now();
  const r = await run([
    {
      table: 'trees',
      id,
      fields: {
        meadow_id: meadowId,
        label: String(c + 1),
        lat: data.lat ?? null,
        lng: data.lng ?? null,
        position_source: data.lat != null ? (data.position_source ?? 'manual') : null,
        stem_form: 'hochstamm',
        visibility: null,
        self_pick: null,
        created_at: ts,
        updated_at: ts,
      },
    },
  ]);
  return r.ok ? { ok: true, id } : r;
}

export async function deleteTree(id: string): Promise<ActionResult> {
  return run([change('trees', id, { deleted_at: now() })]);
}

// ───────── Sorten am Baum ─────────

export async function saveGraft(id: string | null, treeId: string, fields: Record<string, unknown>): Promise<ActionResult> {
  const gid = id ?? uuid();
  const changes: PushChange[] = [];
  if (!id) {
    const [{ c }] = await db.execute<{ c: number }>(sql`SELECT COUNT(*)::int AS c FROM grafts WHERE tree_id = ${treeId} AND deleted_at IS NULL`);
    changes.push({ table: 'grafts', id: gid, fields: { tree_id: treeId, is_main: c ? 0 : 1, status: 'unbestimmt', ...fields, created_at: now(), updated_at: now() } });
  } else changes.push(change('grafts', gid, fields));
  // Nur eine Hauptsorte pro Baum
  if (fields.is_main === 1) {
    const others = await db.execute<{ id: string }>(sql`SELECT id FROM grafts WHERE tree_id = ${treeId} AND id <> ${gid} AND is_main = 1 AND deleted_at IS NULL`);
    for (const o of others) changes.push(change('grafts', o.id, { is_main: 0 }));
  }
  const r = await run(changes);
  return r.ok ? { ok: true, id: gid } : r;
}

// ───────── Einträge ─────────

export type LogInput = { type: LogType; date: string; graft_id?: string | null; bonitur?: number | null; kg?: number | null; duration_min?: number | null; notes?: string | null; author?: string | null };

export async function addLog(treeId: string, data: LogInput): Promise<ActionResult> {
  const id = uuid();
  const ts = now();
  const r = await run([{ table: 'logs', id, fields: { tree_id: treeId, ...data, created_at: ts, updated_at: ts } }]);
  return r.ok ? { ok: true, id } : r;
}

/** Sammel-Einsatz: gleiche Maßnahme für viele Bäume, Stunden gleichmäßig verteilt. */
export async function addLogsBatch(treeIds: string[], data: Omit<LogInput, 'duration_min'> & { hours?: number | null }): Promise<ActionResult> {
  if (!treeIds.length) return { ok: false, error: 'Keine Bäume ausgewählt.' };
  const minutes = data.hours ? Math.round((data.hours * 60) / treeIds.length) : null;
  const ts = now();
  const { hours: _h, ...rest } = data;
  void _h;
  const changes = treeIds.map((treeId) => ({ table: 'logs' as const, id: uuid(), fields: { tree_id: treeId, ...rest, duration_min: minutes, created_at: ts, updated_at: ts } }));
  return run(changes);
}

// ───────── Sortenkatalog ─────────

export async function saveVariety(id: string | null, fields: Record<string, unknown>): Promise<ActionResult> {
  const vid = id ?? uuid();
  const r = await run([id ? change('varieties', vid, fields) : { table: 'varieties', id: vid, fields: { ...fields, created_at: now(), updated_at: now() } }]);
  return r.ok ? { ok: true, id: vid } : r;
}

// ───────── Einstellungen ─────────

export async function setTileSource(tileSource: string, customTileUrl?: string): Promise<ActionResult> {
  const actor = await currentActor();
  const url = (customTileUrl ?? '').trim().slice(0, 500);
  if (url && !/^https:\/\/.+\{z\}.+\{x\}.+\{y\}/.test(url) && !/^https:\/\/.+\{z\}.+\{y\}.+\{x\}/.test(url)) {
    return { ok: false, error: 'Die URL muss mit https:// beginnen und {z}, {x} und {y} enthalten.' };
  }
  await db.execute(sql`UPDATE users SET tile_source = ${tileSource.slice(0, 40)}, custom_tile_url = ${url}, updated_at = now() WHERE id = ${actor.id}`);
  revalidatePath('/app', 'layout');
  return { ok: true };
}

// ───────── Fotos ─────────

/** Legt die Foto-Zeile an; die Datei lädt der Browser danach per PUT /api/v1/photos/<id>/file hoch. */
export async function createPhoto(treeId: string, meta: { kind: string; caption?: string | null; graft_id?: string | null; log_id?: string | null; taken_at?: string }): Promise<ActionResult> {
  const id = uuid();
  const ts = now();
  const r = await run([{ table: 'photos', id, fields: { tree_id: treeId, kind: meta.kind, caption: meta.caption ?? null, graft_id: meta.graft_id ?? null, log_id: meta.log_id ?? null, taken_at: meta.taken_at ?? ts, created_at: ts, updated_at: ts } }]);
  return r.ok ? { ok: true, id } : r;
}

/** Foto als Profilbild des Baums (öffentliche Infoseite, Listen) festlegen oder entfernen. */
export async function setTreeCover(treeId: string, photoId: string | null): Promise<ActionResult> {
  const actor = await currentActor();
  if (!canEdit(await treeRole(db, actor.id, treeId))) return { ok: false, error: 'Keine Berechtigung' };
  if (photoId) {
    const rows = await db.execute(sql`SELECT 1 FROM photos WHERE id = ${photoId} AND tree_id = ${treeId} AND deleted_at IS NULL AND file_key IS NOT NULL`);
    if (!rows.length) return { ok: false, error: 'Foto nicht gefunden' };
  }
  await db.execute(sql`UPDATE trees SET cover_photo_id = ${photoId} WHERE id = ${treeId}`);
  revalidatePath('/app', 'layout');
  return { ok: true };
}

/** Öffentlicher Infotext der Wiesenseite (im Gegensatz zu den Notizen öffentlich). */
export async function setMeadowPublicInfo(meadowId: string, text: string): Promise<ActionResult> {
  const actor = await currentActor();
  if (!canEdit(await meadowRole(db, actor.id, meadowId))) return { ok: false, error: 'Keine Berechtigung' };
  const t = text.trim().slice(0, 4000) || null;
  await db.execute(sql`UPDATE meadows SET public_info = ${t} WHERE id = ${meadowId}`);
  revalidatePath('/app', 'layout');
  return { ok: true };
}

