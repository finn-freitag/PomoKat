'use server';

import { sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';

import { graftFieldsFromDeterminations, isValidTileTemplate, MEADOW_COLORS, notGoneSql, pointInPolygon, splitMinutes, todayIso, type LatLng, type LogType, type PushChange, type SyncTable } from '@pomokat/shared';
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
    { table: 'meadows', id, fields: { name: name?.trim() || `Fläche ${c + 1}`, polygon, color: MEADOW_COLORS[c % MEADOW_COLORS.length], visibility: null, self_pick: 0, created_at: ts, updated_at: ts } },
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
type MeadowHit = { id: string; polygon: LatLng[]; role: string; owner_id: string };

/** Bearbeitbare Flächen, die den Punkt enthalten (optional nur eines Eigentümers). */
async function editableMeadowAt(actorId: string, p: { lat: number; lng: number }, ownerId?: string): Promise<string | null> {
  const meadows = await db.execute<MeadowHit>(sql`
    SELECT m.id, m.polygon, m.owner_id, CASE WHEN m.owner_id = ${actorId} THEN 'owner' ELSE (SELECT s.role FROM shares s WHERE s.target_user_id = ${actorId} AND s.scope = 'meadow' AND s.scope_id = m.id LIMIT 1) END AS role
    FROM meadows m WHERE m.deleted_at IS NULL AND ${meadowVisibleSql(actorId)}`);
  return (
    meadows.find((m) => canEdit(m.role as 'edit') && (!ownerId || m.owner_id === ownerId) && m.polygon.length >= 3 && pointInPolygon(p, m.polygon))?.id ?? null
  );
}

/** Nächste freie fortlaufende Nummer: höchste numerische Nummer der (nicht gelöschten) Bäume + 1. */
async function nextTreeLabel(meadowId: string | null, ownerId: string): Promise<string> {
  const [{ n }] = await db.execute<{ n: number }>(
    meadowId
      ? sql`SELECT COALESCE(MAX(label::int), 0)::int AS n FROM trees WHERE meadow_id = ${meadowId} AND deleted_at IS NULL AND label ~ '^[0-9]{1,9}$'`
      : sql`SELECT COALESCE(MAX(label::int), 0)::int AS n FROM trees WHERE meadow_id IS NULL AND owner_id = ${ownerId} AND deleted_at IS NULL AND label ~ '^[0-9]{1,9}$'`,
  );
  return String(n + 1);
}

/** Neuer Baum: Fläche per Punkt-in-Polygon, fortlaufende Nummer pro Fläche. */
export async function createTree(data: { lat?: number | null; lng?: number | null; meadow_id?: string | null; position_source?: 'gps' | 'manual' | null }): Promise<ActionResult> {
  const actor = await currentActor();
  let meadowId = data.meadow_id ?? null;
  if (!meadowId && data.lat != null && data.lng != null) meadowId = await editableMeadowAt(actor.id, { lat: data.lat, lng: data.lng });
  const label = await nextTreeLabel(meadowId, actor.id);
  const id = uuid();
  const ts = now();
  const r = await run([
    {
      table: 'trees',
      id,
      fields: {
        meadow_id: meadowId,
        label,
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

/**
 * Baum verschieben: neue Position und – falls der Punkt in einer bearbeitbaren
 * Fläche desselben Eigentümers liegt – die passende Fläche zuordnen.
 */
export async function moveTree(id: string, lat: number, lng: number): Promise<ActionResult> {
  const actor = await currentActor();
  const [tree] = await db.execute<{ owner_id: string; meadow_id: string | null }>(sql`SELECT owner_id, meadow_id FROM trees WHERE id = ${id} AND deleted_at IS NULL`);
  if (!tree) return { ok: false, error: 'Baum nicht gefunden.' };
  const fields: Record<string, unknown> = { lat, lng, position_source: 'manual', gps_accuracy: null };
  const meadowId = await editableMeadowAt(actor.id, { lat, lng }, tree.owner_id);
  if (meadowId && meadowId !== tree.meadow_id) fields.meadow_id = meadowId;
  return run([change('trees', id, fields)]);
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
  // Obstart des Baums an die Sorte anpassen, solange keine andere Sorte am Baum die bisherige Art bestätigt
  if (typeof fields.variety_id === 'string') {
    const [row] = await db.execute<{ v_species: string; t_species: string; same: number }>(sql`
      SELECT v.species AS v_species, t.species AS t_species,
        (SELECT COUNT(*)::int FROM grafts g JOIN varieties v2 ON v2.id = g.variety_id
          WHERE g.tree_id = t.id AND g.id <> ${gid} AND g.deleted_at IS NULL AND v2.species = t.species) AS same
      FROM varieties v, trees t WHERE v.id = ${fields.variety_id} AND t.id = ${treeId}`);
    if (row && row.v_species !== row.t_species && row.same === 0) changes.push(change('trees', treeId, { species: row.v_species }));
  }
  // Nur eine Hauptsorte pro Baum
  if (fields.is_main === 1) {
    const others = await db.execute<{ id: string }>(sql`SELECT id FROM grafts WHERE tree_id = ${treeId} AND id <> ${gid} AND is_main = 1 AND deleted_at IS NULL`);
    for (const o of others) changes.push(change('grafts', o.id, { is_main: 0 }));
  }
  const r = await run(changes);
  return r.ok ? { ok: true, id: gid } : r;
}

// ───────── Einträge ─────────

export type LogInput = {
  type: LogType;
  date: string;
  graft_id?: string | null;
  bonitur?: number | null;
  kg?: number | null;
  amount?: number | null;
  unit?: string | null;
  duration_min?: number | null;
  notes?: string | null;
  author?: string | null;
};

export async function addLog(treeId: string, data: LogInput): Promise<ActionResult> {
  const id = uuid();
  const ts = now();
  const r = await run([{ table: 'logs', id, fields: { tree_id: treeId, ...data, created_at: ts, updated_at: ts } }]);
  return r.ok ? { ok: true, id } : r;
}

/** Sammel-Einsatz: gleiche Maßnahme für viele Bäume, Stunden gleichmäßig verteilt. */
export async function addLogsBatch(treeIds: string[], data: Omit<LogInput, 'duration_min'> & { hours?: number | null }): Promise<ActionResult> {
  if (!treeIds.length) return { ok: false, error: 'Keine Bäume ausgewählt.' };
  // Gesamtminuten ohne Rundungsverlust verteilen (Rest je 1 min auf die ersten Bäume)
  const minutes = data.hours ? splitMinutes(data.hours * 60, treeIds.length) : null;
  const ts = now();
  const { hours: _h, ...rest } = data;
  void _h;
  const changes = treeIds.map((treeId, i) => ({ table: 'logs' as const, id: uuid(), fields: { tree_id: treeId, ...rest, duration_min: minutes ? minutes[i] : null, created_at: ts, updated_at: ts } }));
  return run(changes);
}

// ───────── Bestimmungshistorie ─────────

export type DeterminationInput = {
  date: string;
  determined_by?: string | null;
  status: string;
  variety_id?: string | null;
  method?: string | null;
  sample_count?: number | null;
  notes?: string | null;
};

/**
 * Bestimmung speichern bzw. löschen und den aktuellen Stand der Sorte am Baum
 * (Status, Bestimmer, Datum, Begründung, ggf. Sorte) aus der Historie ableiten.
 */
async function determinationChanges(graftId: string, upsert: { id: string; isNew: boolean; fields: Record<string, unknown> } | null, deleteId: string | null): Promise<PushChange[] | string> {
  const [g] = await db.execute<{ tree_id: string; status: string; determined_at: string | null; determined_by: string | null; determination_notes: string | null; variety_id: string | null }>(
    sql`SELECT tree_id, status, determined_at, determined_by, determination_notes, variety_id FROM grafts WHERE id = ${graftId} AND deleted_at IS NULL`,
  );
  if (!g) return 'Sorte am Baum nicht gefunden.';
  const rows = await db.execute<{ id: string; date: string; status: string; determined_by: string | null; variety_id: string | null; notes: string | null; created_at: string }>(
    sql`SELECT id, date, status, determined_by, variety_id, notes, created_at FROM determinations WHERE graft_id = ${graftId} AND deleted_at IS NULL`,
  );
  const ts = now();
  const changes: PushChange[] = [];
  let list = rows.filter((r) => r.id !== deleteId);
  if (deleteId) changes.push(change('determinations', deleteId, { deleted_at: ts }));
  if (upsert) {
    const f = upsert.fields;
    const merged = { id: upsert.id, created_at: rows.find((r) => r.id === upsert.id)?.created_at ?? ts, date: String(f.date), status: String(f.status), determined_by: (f.determined_by as string) ?? null, variety_id: (f.variety_id as string) ?? null, notes: (f.notes as string) ?? null };
    list = [...list.filter((r) => r.id !== upsert.id), merged];
    changes.push(upsert.isNew ? { table: 'determinations', id: upsert.id, fields: { tree_id: g.tree_id, graft_id: graftId, ...f, created_at: ts, updated_at: ts } } : change('determinations', upsert.id, f));
  }
  const derived = graftFieldsFromDeterminations(list, upsert?.id);
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(derived)) if ((g as Record<string, unknown>)[k] !== v) patch[k] = v;
  if (Object.keys(patch).length) changes.push(change('grafts', graftId, patch));
  return changes;
}

export async function saveDetermination(id: string | null, graftId: string, fields: DeterminationInput): Promise<ActionResult> {
  const did = id ?? uuid();
  const clean: Record<string, unknown> = {
    date: fields.date || todayIso(),
    determined_by: fields.determined_by?.trim() || null,
    status: fields.status,
    variety_id: fields.variety_id || null,
    method: fields.method || null,
    sample_count: fields.sample_count ?? null,
    notes: fields.notes?.trim() || null,
  };
  const changes = await determinationChanges(graftId, { id: did, isNew: !id, fields: clean }, null);
  if (typeof changes === 'string') return { ok: false, error: changes };
  const r = await run(changes);
  return r.ok ? { ok: true, id: did } : r;
}

export async function deleteDetermination(id: string, graftId: string): Promise<ActionResult> {
  const changes = await determinationChanges(graftId, null, id);
  if (typeof changes === 'string') return { ok: false, error: changes };
  return run(changes);
}

// ───────── Pflegeplanung ─────────

export type TaskInput = { tree_id?: string | null; meadow_id?: string | null; type: LogType; due: string; notes?: string | null };

export async function saveTask(id: string | null, data: TaskInput): Promise<ActionResult> {
  const tid = id ?? uuid();
  const ts = now();
  const fields: Record<string, unknown> = { type: data.type, due: data.due, notes: data.notes?.trim() || null };
  const r = await run([id ? change('tasks', tid, fields) : { table: 'tasks', id: tid, fields: { ...fields, tree_id: data.tree_id ?? null, meadow_id: data.tree_id ? null : (data.meadow_id ?? null), created_at: ts, updated_at: ts } }]);
  return r.ok ? { ok: true, id: tid } : r;
}

/**
 * Geplante Maßnahme erledigen: Sie wird zum normalen Eintrag – bei einer
 * Baum-Aufgabe ein Eintrag am Baum, bei einer Flächen-Aufgabe je lebendem Baum
 * der Fläche einer (Stunden gleichmäßig verteilt, wie beim Sammel-Einsatz).
 */
export async function completeTask(id: string, data: { date: string; hours?: number | null; notes?: string | null; author?: string | null }): Promise<ActionResult> {
  const [t] = await db.execute<{ tree_id: string | null; meadow_id: string | null; type: LogType; notes: string | null; done_at: string | null }>(
    sql`SELECT tree_id, meadow_id, type, notes, done_at FROM tasks WHERE id = ${id} AND deleted_at IS NULL`,
  );
  if (!t) return { ok: false, error: 'Aufgabe nicht gefunden.' };
  if (t.done_at) return { ok: false, error: 'Die Aufgabe ist bereits erledigt.' };
  const ts = now();
  const date = data.date || todayIso();
  const notes = data.notes?.trim() || t.notes || null;
  let treeIds: string[];
  if (t.tree_id) treeIds = [t.tree_id];
  else {
    const rows = await db.execute<{ id: string }>(
      sql`SELECT id FROM trees WHERE meadow_id = ${t.meadow_id} AND deleted_at IS NULL AND ${sql.raw(notGoneSql('tree_status'))} ORDER BY created_at`,
    );
    treeIds = rows.map((r) => r.id);
  }
  const minutes = data.hours ? splitMinutes(data.hours * 60, Math.max(1, treeIds.length)) : null;
  const logs: PushChange[] = treeIds.map((treeId, i) => ({
    table: 'logs',
    id: uuid(),
    fields: { tree_id: treeId, type: t.type, date, notes, author: data.author?.trim() || null, duration_min: minutes ? minutes[i] : null, created_at: ts, updated_at: ts },
  }));
  const r = await run([...logs, change('tasks', id, { done_at: date, done_log_id: t.tree_id ? (logs[0]?.id ?? null) : null })]);
  return r.ok ? { ok: true, id, ids: logs.map((l) => l.id) } : r;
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
  if (url && !isValidTileTemplate(url)) {
    return { ok: false, error: 'Gültig ist eine HTTPS-XYZ-URL mit {z}/{x}/{y} oder eine HTTPS-WMS-URL mit Layer-Angabe (LAYERS=…).' };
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
  // Das Titelbild ist öffentlich (auch ohne Foto-Freigabe) – daher nur die Eigentümerin
  if ((await treeRole(db, actor.id, treeId)) !== 'owner') return { ok: false, error: 'Nur die Eigentümerin bzw. der Eigentümer kann das Titelbild festlegen.' };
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
  // Text auf der öffentlichen Wiesenseite: nur die Eigentümerin
  if ((await meadowRole(db, actor.id, meadowId)) !== 'owner') return { ok: false, error: 'Nur die Eigentümerin bzw. der Eigentümer kann den öffentlichen Infotext ändern.' };
  const t = text.trim().slice(0, 4000) || null;
  await db.execute(sql`UPDATE meadows SET public_info = ${t} WHERE id = ${meadowId}`);
  revalidatePath('/app', 'layout');
  return { ok: true };
}

