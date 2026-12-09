import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import { isBuiltinVarietyId, isUuid, PARENT_UNKNOWN_MESSAGE, protectLegacyPush, SYNC_DATA_VERSION, SYNC_TABLES, type AccessRole, type PushChange, type PushResult, type SyncTable } from '@pomokat/shared';
import { randomShortId } from '../ids';
import { withWriteTx, type Tx } from '../db';
import { canEdit, meadowRole, treeRole } from './access';
import { schedulePhotoPurge } from './photoCleanup';
import { cleanFields, isJsonField, ValidationError } from './validate';

/**
 * Einzige Schreibstelle für Fachdaten – genutzt vom Sync-Push der App und von
 * den Server Actions der Web-Oberfläche. Prüft Rechte, validiert Felder,
 * vergibt server_seq und setzt die Konfliktregeln um:
 *  - pro Feld gewinnt die zuletzt beim Server eingegangene Änderung
 *  - gelöschte Zeilen werden nicht wiederbelebt (Löschung hat Vorrang)
 */

export type Actor = { id: string; display_name: string };

type Row = Record<string, unknown>;

const TREE_CHILDREN = ['grafts', 'determinations', 'logs', 'photos'] as const;
type ChildTable = (typeof TREE_CHILDREN)[number];
const isChild = (t: SyncTable): t is ChildTable => (TREE_CHILDREN as readonly string[]).includes(t);

/** Felder, die nur der Eigentümer ändern darf. */
const OWNER_ONLY: Partial<Record<SyncTable, string[]>> = {
  meadows: ['visibility', 'deleted_at'],
  trees: ['visibility', 'deleted_at'],
};

/** Felder, die nach dem Anlegen nicht mehr geändert werden. */
const IMMUTABLE: Partial<Record<SyncTable, string[]>> = {
  trees: ['short_id'],
  grafts: ['tree_id'],
  determinations: ['tree_id', 'graft_id'],
  logs: ['tree_id'],
  photos: ['tree_id'],
  tasks: ['tree_id', 'meadow_id'],
};

export const MEADOW_UNKNOWN_MESSAGE = 'Fläche unbekannt';

const nowIso = () => new Date().toISOString();

function value(k: string, v: unknown): SQL {
  if (isJsonField(k)) return v == null ? sql`NULL` : sql`${JSON.stringify(v)}::jsonb`;
  return sql`${v}`;
}

/** JSON mit sortierten Schlüsseln (jsonb ordnet Schlüssel selbst um). */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as Row)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Row)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/** Entspricht der neue Wert dem gespeicherten? (Zahlen kommen aus PG als number.) */
export function sameValue(field: string, stored: unknown, incoming: unknown): boolean {
  if (isJsonField(field)) return stableJson(stored) === stableJson(incoming);
  const a = stored ?? null, b = incoming ?? null;
  if (a === b) return true;
  if (typeof a === 'number' || typeof b === 'number') return a != null && b != null && Number(a) === Number(b);
  return false;
}

async function getRow(tx: Tx, table: SyncTable, id: string): Promise<Row | null> {
  const rows = await tx.execute<Row>(sql`SELECT * FROM ${sql.identifier(table)} WHERE id = ${id} FOR UPDATE`);
  return rows[0] ?? null;
}

async function insertRow(tx: Tx, table: SyncTable, data: Row): Promise<number> {
  const keys = Object.keys(data);
  const rows = await tx.execute<{ server_seq: number }>(
    sql`INSERT INTO ${sql.identifier(table)} (${sql.join(keys.map((k) => sql.identifier(k)), sql`, `)})
        VALUES (${sql.join(keys.map((k) => value(k, data[k])), sql`, `)}) RETURNING server_seq`,
  );
  return rows[0].server_seq;
}

async function updateRow(tx: Tx, table: SyncTable, id: string, data: Row): Promise<number> {
  const keys = Object.keys(data);
  const sets = keys.map((k) => sql`${sql.identifier(k)} = ${value(k, data[k])}`);
  sets.push(sql`server_seq = nextval('sync_seq')`);
  const rows = await tx.execute<{ server_seq: number }>(
    sql`UPDATE ${sql.identifier(table)} SET ${sql.join(sets, sql`, `)} WHERE id = ${id} RETURNING server_seq`,
  );
  return rows[0].server_seq;
}

async function treeOf(tx: Tx, treeId: string) {
  const rows = await tx.execute<{ id: string; owner_id: string; deleted_at: string | null; meadow_id: string | null }>(
    sql`SELECT id, owner_id, deleted_at, meadow_id FROM trees WHERE id = ${treeId}`,
  );
  return rows[0] ?? null;
}

/** Sorte am Baum: mitgeliefert, eigene des Nutzers oder des Baum-Eigentümers. */
async function varietyAllowed(tx: Tx, varietyId: string, actorId: string, treeOwnerId: string) {
  if (isBuiltinVarietyId(varietyId)) return true;
  const rows = await tx.execute<{ ok: number }>(
    sql`SELECT 1 AS ok FROM varieties WHERE id = ${varietyId} AND (owner_id IS NULL OR owner_id = ${actorId} OR owner_id = ${treeOwnerId})`,
  );
  return rows.length > 0;
}

async function sameTreeRef(tx: Tx, table: 'grafts' | 'logs', id: string, treeId: string) {
  const rows = await tx.execute(sql`SELECT 1 FROM ${sql.identifier(table)} WHERE id = ${id} AND tree_id = ${treeId}`);
  return rows.length > 0;
}

async function uniqueShortId(tx: Tx, wanted: string | null, treeId: string): Promise<string> {
  let sid = wanted;
  for (let i = 0; i < 50; i++) {
    if (sid) {
      const rows = await tx.execute(sql`SELECT 1 FROM trees WHERE short_id = ${sid} AND id <> ${treeId}`);
      if (!rows.length) return sid;
    }
    sid = randomShortId(i < 20 ? 5 : 6);
  }
  throw new Error('Keine freie Kurz-ID gefunden');
}

/** Kurz-ID für die öffentliche Wiesenseite /w/<id> (eigener Namensraum, nur serverseitig). */
export async function uniqueMeadowShortId(tx: Tx): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const sid = randomShortId(6);
    const rows = await tx.execute(sql`SELECT 1 FROM meadows WHERE short_id = ${sid}`);
    if (!rows.length) return sid;
  }
  throw new Error('Keine freie Kurz-ID gefunden');
}

/** Kurz-ID der Wiesenseite sicherstellen (falls eine Fläche noch keine hat). */
export async function ensureMeadowShortId(meadowId: string): Promise<string | null> {
  return withWriteTx(async (tx) => {
    const [m] = await tx.execute<{ short_id: string | null }>(sql`SELECT short_id FROM meadows WHERE id = ${meadowId} FOR UPDATE`);
    if (!m) return null;
    if (m.short_id) return m.short_id;
    const sid = await uniqueMeadowShortId(tx);
    await tx.execute(sql`UPDATE meadows SET short_id = ${sid} WHERE id = ${meadowId}`);
    return sid;
  });
}

/** Bäume einer gelöschten Fläche verlieren nur die Zuordnung; geplante Flächen-Maßnahmen entfallen. */
async function detachTreesFromMeadow(tx: Tx, meadowId: string, ts: string) {
  await tx.execute(sql`UPDATE trees SET meadow_id = NULL, updated_at = ${ts}, server_seq = nextval('sync_seq') WHERE meadow_id = ${meadowId}`);
  await tx.execute(
    sql`UPDATE tasks SET deleted_at = ${ts}, updated_at = ${ts}, server_seq = nextval('sync_seq') WHERE meadow_id = ${meadowId} AND deleted_at IS NULL`,
  );
}

/** Gelöschte Sorte am Baum: ihre Bestimmungshistorie ebenfalls als gelöscht markieren. */
async function cascadeGraftDelete(tx: Tx, graftId: string, ts: string) {
  await tx.execute(
    sql`UPDATE determinations SET deleted_at = ${ts}, updated_at = ${ts}, server_seq = nextval('sync_seq') WHERE graft_id = ${graftId} AND deleted_at IS NULL`,
  );
}

/** Gelöschter Baum: Sorten, Einträge und Fotos ebenfalls als gelöscht markieren. */
async function cascadeTreeDelete(tx: Tx, treeId: string, ts: string) {
  for (const t of [...TREE_CHILDREN, 'tasks'] as const) {
    await tx.execute(
      sql`UPDATE ${sql.identifier(t)} SET deleted_at = ${ts}, updated_at = ${ts}, server_seq = nextval('sync_seq') WHERE tree_id = ${treeId} AND deleted_at IS NULL`,
    );
  }
}

/**
 * @param dataVersion Datenstand des Clients (siehe SYNC_DATA_VERSION); ältere
 *   Clients dürfen Ersatzwerte aus der Pull-Abbildung nicht zurückschreiben.
 */
export async function applyChange(tx: Tx, actor: Actor, change: PushChange, dataVersion: number = SYNC_DATA_VERSION): Promise<PushResult> {
  const { table, id } = change;
  const base = { table, id };
  if (!(SYNC_TABLES as readonly string[]).includes(table) || !isUuid(id)) return { ...base, status: 'invalid', message: 'Unbekannte Tabelle oder ID' };

  let fields: Row;
  try {
    fields = cleanFields(table, change.fields);
  } catch (e) {
    if (e instanceof ValidationError) return { ...base, status: 'invalid', message: e.message };
    return { ...base, status: 'invalid', message: 'Ungültige Daten' };
  }

  const existing = await getRow(tx, table, id);
  const ts = (fields.updated_at as string) || nowIso();
  fields.updated_at = ts;

  // ── Neu anlegen ──
  if (!existing) {
    if (fields.deleted_at) return { ...base, status: 'deleted' }; // nie gesehene, schon gelöschte Zeile: nichts zu tun
    fields.created_at = (fields.created_at as string) || ts;
    const fix: Row = {};
    const data: Row = { id, ...fields };

    if (table === 'meadows') {
      if (!data.name) return { ...base, status: 'invalid', message: 'name fehlt' };
      data.owner_id = actor.id;
      data.created_by = actor.id;
      data.short_id = await uniqueMeadowShortId(tx);
    } else if (table === 'varieties') {
      if (isBuiltinVarietyId(id)) return { ...base, status: 'forbidden', message: 'Mitgelieferte Sorten sind schreibgeschützt' };
      if (!data.name) return { ...base, status: 'invalid', message: 'name fehlt' };
      data.owner_id = actor.id;
      data.is_custom = 1;
    } else if (table === 'trees') {
      let owner = actor.id;
      if (data.meadow_id) {
        const role = await meadowRole(tx, actor.id, data.meadow_id as string);
        const m = (await tx.execute<{ owner_id: string; deleted_at: string | null }>(sql`SELECT owner_id, deleted_at FROM meadows WHERE id = ${data.meadow_id as string}`))[0];
        if (!m || m.deleted_at || !canEdit(role)) {
          data.meadow_id = null;
          fix.meadow_id = null;
        } else owner = m.owner_id;
      }
      data.owner_id = owner;
      data.created_by = actor.id;
      const sid = await uniqueShortId(tx, (data.short_id as string) ?? null, id);
      if (sid !== data.short_id) fix.short_id = sid;
      data.short_id = sid;
    } else if (table === 'tasks') {
      const r = await prepareTaskInsert(tx, actor, data, fix);
      if (r) return { ...base, ...r };
    } else if (isChild(table)) {
      if (!data.tree_id) return { ...base, status: 'invalid', message: 'tree_id fehlt' };
      const tree = await treeOf(tx, data.tree_id as string);
      // Baum (noch) unbekannt: Er kommt evtl. erst mit einem späteren Push-Paket –
      // der Client soll die Änderung behalten und erneut senden.
      if (!tree) return { ...base, status: 'retry', message: PARENT_UNKNOWN_MESSAGE };
      if (tree.deleted_at) return { ...base, status: 'deleted' };
      const role = await treeRole(tx, actor.id, tree.id);
      if (!canEdit(role)) return { ...base, status: 'forbidden' };
      data.owner_id = tree.owner_id;
      data.created_by = actor.id;
      data.user_name = actor.display_name;
      await checkChildRefs(tx, table, data, tree.id, tree.owner_id, actor.id, fix);
      if (table === 'logs' && !data.type) return { ...base, status: 'invalid', message: 'type fehlt' };
      if (table === 'determinations' && !data.graft_id) return { ...base, status: 'invalid', message: 'Sorte am Baum fehlt' };
      if (table === 'determinations' && !data.date) return { ...base, status: 'invalid', message: 'date fehlt' };
      if (table === 'photos' && !data.taken_at) data.taken_at = data.created_at;
    }
    const server_seq = await insertRow(tx, table, data);
    return { ...base, status: 'ok', server_seq, ...(Object.keys(fix).length ? { fix } : {}) };
  }

  // ── Ändern / Löschen ──
  if (existing.deleted_at) return { ...base, status: 'deleted', server_seq: existing.server_seq as number };

  const role = await roleForRow(tx, actor.id, table, existing);
  if (!canEdit(role)) return { ...base, status: 'forbidden' };

  fields = protectLegacyPush(table, fields, existing, dataVersion);

  delete fields.created_at; // Anlagezeitpunkt bleibt
  for (const k of IMMUTABLE[table] ?? []) delete fields[k];
  if (role !== 'owner') {
    for (const k of OWNER_ONLY[table] ?? []) delete fields[k];
  }
  if (fields.deleted_at === null) delete fields.deleted_at; // kein Wiederherstellen

  const fix: Row = {};
  if (table === 'trees' && 'meadow_id' in fields && (fields.meadow_id ?? null) === (existing.meadow_id ?? null)) {
    delete fields.meadow_id; // unverändert
  } else if (table === 'trees' && 'meadow_id' in fields && fields.meadow_id == null && role !== 'owner') {
    // Vom Flächen-Schutz lösen darf nur die Eigentümerin: Ohne Fläche gälte sonst
    // nur noch die (evtl. offenere) Konto-/Baum-Sichtbarkeit.
    fix.meadow_id = existing.meadow_id ?? null;
    delete fields.meadow_id;
  } else if (table === 'trees' && 'meadow_id' in fields && fields.meadow_id) {
    const m = (await tx.execute<{ owner_id: string; deleted_at: string | null }>(sql`SELECT owner_id, deleted_at FROM meadows WHERE id = ${fields.meadow_id as string}`))[0];
    const mrole = m ? await meadowRole(tx, actor.id, fields.meadow_id as string) : null;
    // Ein Baum kann nur auf Flächen desselben Eigentümers liegen
    if (!m || m.deleted_at || m.owner_id !== existing.owner_id || !canEdit(mrole)) {
      fix.meadow_id = existing.meadow_id ?? null;
      delete fields.meadow_id;
    }
  }
  if (isChild(table)) await checkChildRefs(tx, table, fields, existing.tree_id as string, existing.owner_id as string, actor.id, fix);
  if (table === 'tasks' && fields.done_log_id) await checkTaskLog(tx, fields, existing.owner_id as string, fix);

  // Unveränderte Felder verwerfen: Sie dürfen keine zwischenzeitlichen Änderungen
  // anderer Geräte überschreiben (LWW pro Feld) und lösen keine neue server_seq aus.
  for (const k of Object.keys(fields)) {
    if (k !== 'updated_at' && sameValue(k, existing[k], fields[k])) delete fields[k];
  }

  const changed = Object.keys(fields).filter((k) => k !== 'updated_at');
  if (!changed.length) return { ...base, status: 'ok', server_seq: existing.server_seq as number, ...(Object.keys(fix).length ? { fix } : {}) };

  const server_seq = await updateRow(tx, table, id, fields);
  if (fields.deleted_at) {
    if (table === 'meadows') await detachTreesFromMeadow(tx, id, ts);
    if (table === 'trees') await cascadeTreeDelete(tx, id, ts);
    if (table === 'grafts') await cascadeGraftDelete(tx, id, ts);
  }
  return { ...base, status: 'ok', server_seq, ...(Object.keys(fix).length ? { fix } : {}) };
}

/**
 * Neue geplante Maßnahme: gehört zu einem Baum (dann gilt dessen Recht) oder
 * zu einer Fläche (Recht an der Fläche). Liefert ein Ergebnis nur bei Abbruch.
 */
async function prepareTaskInsert(tx: Tx, actor: Actor, data: Row, fix: Row): Promise<Omit<PushResult, 'table' | 'id'> | null> {
  if (!data.type) return { status: 'invalid', message: 'type fehlt' };
  if (!data.due) return { status: 'invalid', message: 'due fehlt' };
  if (data.tree_id) {
    data.meadow_id = null; // Baum-Aufgabe: Fläche ergibt sich aus dem Baum
    const tree = await treeOf(tx, data.tree_id as string);
    if (!tree) return { status: 'retry', message: PARENT_UNKNOWN_MESSAGE };
    if (tree.deleted_at) return { status: 'deleted' };
    if (!canEdit(await treeRole(tx, actor.id, tree.id))) return { status: 'forbidden' };
    data.owner_id = tree.owner_id;
  } else if (data.meadow_id) {
    const [m] = await tx.execute<{ owner_id: string; deleted_at: string | null }>(sql`SELECT owner_id, deleted_at FROM meadows WHERE id = ${data.meadow_id as string}`);
    if (!m) return { status: 'retry', message: MEADOW_UNKNOWN_MESSAGE };
    if (m.deleted_at) return { status: 'deleted' };
    if (!canEdit(await meadowRole(tx, actor.id, data.meadow_id as string))) return { status: 'forbidden' };
    data.owner_id = m.owner_id;
  } else {
    return { status: 'invalid', message: 'Baum oder Fläche fehlt' };
  }
  data.created_by = actor.id;
  data.user_name = actor.display_name;
  if (data.done_log_id) await checkTaskLog(tx, data, data.owner_id as string, fix);
  return null;
}

/** Erledigt-Verweis nur auf einen Eintrag desselben Eigentümers. */
async function checkTaskLog(tx: Tx, data: Row, ownerId: string, fix: Row) {
  const rows = await tx.execute(sql`SELECT 1 FROM logs WHERE id = ${data.done_log_id as string} AND owner_id = ${ownerId}`);
  if (!rows.length) {
    data.done_log_id = null;
    fix.done_log_id = null;
  }
}

async function checkChildRefs(tx: Tx, table: ChildTable, data: Row, treeId: string, treeOwner: string, actorId: string, fix: Row) {
  if ((table === 'grafts' || table === 'determinations') && data.variety_id && !(await varietyAllowed(tx, data.variety_id as string, actorId, treeOwner))) {
    data.variety_id = null;
    fix.variety_id = null;
  }
  // Bestimmung nur für eine Sorte desselben Baums (sonst ungültig – ohne Sorte ergibt sie keinen Sinn)
  if (table === 'determinations' && 'graft_id' in data && data.graft_id && !(await sameTreeRef(tx, 'grafts', data.graft_id as string, treeId))) {
    data.graft_id = null;
  }
  for (const [k, ref] of [
    ['graft_id', 'grafts'],
    ['log_id', 'logs'],
  ] as const) {
    if (k in data && data[k] && !(await sameTreeRef(tx, ref, data[k] as string, treeId))) {
      data[k] = null;
      fix[k] = null;
    }
  }
}

async function roleForRow(tx: Tx, userId: string, table: SyncTable, row: Row): Promise<AccessRole | null> {
  if (row.owner_id === userId) return 'owner';
  if (table === 'varieties') return null; // eigene Sorten bearbeitet nur der Eigentümer
  if (table === 'meadows') return meadowRole(tx, userId, row.id as string);
  if (table === 'trees') return treeRole(tx, userId, row.id as string);
  if (table === 'tasks') return row.tree_id ? treeRole(tx, userId, row.tree_id as string) : meadowRole(tx, userId, row.meadow_id as string);
  return treeRole(tx, userId, row.tree_id as string);
}

/** Wurden Fotos (direkt oder über ihren Baum) gelöscht? Dann Dateien nach dem Commit entfernen. */
function purgeAfterDelete(changes: PushChange[], results: PushResult[]) {
  if (results.some((r, i) => r.status === 'ok' && (r.table === 'photos' || r.table === 'trees') && changes[i]?.fields?.deleted_at)) schedulePhotoPurge();
}

/** Mehrere Änderungen in einer Transaktion (Sync-Push). */
export async function applyChanges(actor: Actor, changes: PushChange[], dataVersion: number = SYNC_DATA_VERSION): Promise<PushResult[]> {
  const results = await applyChangesTx(actor, changes, dataVersion);
  purgeAfterDelete(changes, results);
  return results;
}

async function applyChangesTx(actor: Actor, changes: PushChange[], dataVersion: number): Promise<PushResult[]> {
  return withWriteTx(async (tx) => {
    const results: PushResult[] = [];
    for (const c of changes) {
      // Jede Änderung in einem eigenen Savepoint, damit ein Fehler nicht alles zurückrollt
      try {
        results.push(await tx.transaction((sp) => applyChange(sp as Tx, actor, c, dataVersion)));
      } catch (e) {
        console.warn('[PomoKat] Push-Fehler', c.table, c.id, e);
        // vorübergehender Fehler: Client soll es später erneut versuchen (ältere Apps verwerfen wie bisher)
        results.push({ table: c.table, id: c.id, status: 'retry', message: 'Serverfehler beim Speichern' });
      }
    }
    return results;
  });
}

export class MutationError extends Error {
  constructor(public result: PushResult) {
    super(result.status === 'forbidden' ? 'Keine Berechtigung' : result.status === 'deleted' ? 'Der Datensatz wurde gelöscht' : result.message || 'Ungültige Eingabe');
  }
}

/** Für die Web-Oberfläche: eine oder mehrere Änderungen, Fehler werfen. */
export async function mutate(actor: Actor, ...changes: PushChange[]): Promise<PushResult[]> {
  const results = await withWriteTx(async (tx) => {
    const results: PushResult[] = [];
    for (const c of changes) {
      const r = await applyChange(tx, actor, c);
      if (r.status !== 'ok') throw new MutationError(r);
      results.push(r);
    }
    return results;
  });
  purgeAfterDelete(changes, results);
  return results;
}
