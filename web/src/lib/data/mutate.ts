import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import { isBuiltinVarietyId, isUuid, SYNC_TABLES, type AccessRole, type PushChange, type PushResult, type SyncTable } from '@pomokat/shared';
import { randomShortId } from '../ids';
import { withWriteTx, type Tx } from '../db';
import { canEdit, meadowRole, treeRole } from './access';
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

const TREE_CHILDREN = ['grafts', 'logs', 'photos'] as const;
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
  logs: ['tree_id'],
  photos: ['tree_id'],
};

const nowIso = () => new Date().toISOString();

function value(k: string, v: unknown): SQL {
  if (isJsonField(k)) return v == null ? sql`NULL` : sql`${JSON.stringify(v)}::jsonb`;
  return sql`${v}`;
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

/** Bäume einer gelöschten Fläche verlieren nur die Zuordnung. */
async function detachTreesFromMeadow(tx: Tx, meadowId: string, ts: string) {
  await tx.execute(sql`UPDATE trees SET meadow_id = NULL, updated_at = ${ts}, server_seq = nextval('sync_seq') WHERE meadow_id = ${meadowId}`);
}

/** Gelöschter Baum: Sorten, Einträge und Fotos ebenfalls als gelöscht markieren. */
async function cascadeTreeDelete(tx: Tx, treeId: string, ts: string) {
  for (const t of TREE_CHILDREN) {
    await tx.execute(
      sql`UPDATE ${sql.identifier(t)} SET deleted_at = ${ts}, updated_at = ${ts}, server_seq = nextval('sync_seq') WHERE tree_id = ${treeId} AND deleted_at IS NULL`,
    );
  }
}

export async function applyChange(tx: Tx, actor: Actor, change: PushChange): Promise<PushResult> {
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
    } else if (isChild(table)) {
      if (!data.tree_id) return { ...base, status: 'invalid', message: 'tree_id fehlt' };
      const tree = await treeOf(tx, data.tree_id as string);
      if (!tree) return { ...base, status: 'invalid', message: 'Baum unbekannt' };
      if (tree.deleted_at) return { ...base, status: 'deleted' };
      const role = await treeRole(tx, actor.id, tree.id);
      if (!canEdit(role)) return { ...base, status: 'forbidden' };
      data.owner_id = tree.owner_id;
      data.created_by = actor.id;
      data.user_name = actor.display_name;
      await checkChildRefs(tx, table, data, tree.id, tree.owner_id, actor.id, fix);
      if (table === 'logs' && !data.type) return { ...base, status: 'invalid', message: 'type fehlt' };
      if (table === 'photos' && !data.taken_at) data.taken_at = data.created_at;
    }
    const server_seq = await insertRow(tx, table, data);
    return { ...base, status: 'ok', server_seq, ...(Object.keys(fix).length ? { fix } : {}) };
  }

  // ── Ändern / Löschen ──
  if (existing.deleted_at) return { ...base, status: 'deleted', server_seq: existing.server_seq as number };

  const role = await roleForRow(tx, actor.id, table, existing);
  if (!canEdit(role)) return { ...base, status: 'forbidden' };

  delete fields.created_at; // Anlagezeitpunkt bleibt
  for (const k of IMMUTABLE[table] ?? []) delete fields[k];
  if (role !== 'owner') {
    for (const k of OWNER_ONLY[table] ?? []) delete fields[k];
  }
  if (fields.deleted_at === null) delete fields.deleted_at; // kein Wiederherstellen

  const fix: Row = {};
  if (table === 'trees' && 'meadow_id' in fields && fields.meadow_id) {
    const m = (await tx.execute<{ owner_id: string; deleted_at: string | null }>(sql`SELECT owner_id, deleted_at FROM meadows WHERE id = ${fields.meadow_id as string}`))[0];
    const mrole = m ? await meadowRole(tx, actor.id, fields.meadow_id as string) : null;
    // Ein Baum kann nur auf Flächen desselben Eigentümers liegen
    if (!m || m.deleted_at || m.owner_id !== existing.owner_id || !canEdit(mrole)) {
      fix.meadow_id = existing.meadow_id ?? null;
      delete fields.meadow_id;
    }
  }
  if (isChild(table)) await checkChildRefs(tx, table, fields, existing.tree_id as string, existing.owner_id as string, actor.id, fix);

  const changed = Object.keys(fields).filter((k) => k !== 'updated_at');
  if (!changed.length) return { ...base, status: 'ok', server_seq: existing.server_seq as number, ...(Object.keys(fix).length ? { fix } : {}) };

  const server_seq = await updateRow(tx, table, id, fields);
  if (fields.deleted_at) {
    if (table === 'meadows') await detachTreesFromMeadow(tx, id, ts);
    if (table === 'trees') await cascadeTreeDelete(tx, id, ts);
  }
  return { ...base, status: 'ok', server_seq, ...(Object.keys(fix).length ? { fix } : {}) };
}

async function checkChildRefs(tx: Tx, table: ChildTable, data: Row, treeId: string, treeOwner: string, actorId: string, fix: Row) {
  if (table === 'grafts' && data.variety_id && !(await varietyAllowed(tx, data.variety_id as string, actorId, treeOwner))) {
    data.variety_id = null;
    fix.variety_id = null;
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
  return treeRole(tx, userId, row.tree_id as string);
}

/** Mehrere Änderungen in einer Transaktion (Sync-Push). */
export async function applyChanges(actor: Actor, changes: PushChange[]): Promise<PushResult[]> {
  return withWriteTx(async (tx) => {
    const results: PushResult[] = [];
    for (const c of changes) {
      // Jede Änderung in einem eigenen Savepoint, damit ein Fehler nicht alles zurückrollt
      try {
        results.push(await tx.transaction((sp) => applyChange(sp as Tx, actor, c)));
      } catch (e) {
        console.warn('[PomoKat] Push-Fehler', c.table, c.id, e);
        results.push({ table: c.table, id: c.id, status: 'invalid', message: 'Serverfehler beim Speichern' });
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
  return withWriteTx(async (tx) => {
    const results: PushResult[] = [];
    for (const c of changes) {
      const r = await applyChange(tx, actor, c);
      if (r.status !== 'ok') throw new MutationError(r);
      results.push(r);
    }
    return results;
  });
}
