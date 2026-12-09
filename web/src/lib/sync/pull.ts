import 'server-only';

import { createHash } from 'node:crypto';

import { sql, type SQL } from 'drizzle-orm';

import { BUILTIN_VARIETY_PREFIX, downgradePulledRow, SYNC_DATA_VERSION, syncTablesFor, type AccessRole, type PulledRow, type PullResponse, type SyncTable } from '@pomokat/shared';
import { db } from '../db';

/**
 * Pull: alle für den Nutzer sichtbaren Zeilen mit server_seq > cursor.
 * Ändern sich die Zugriffsrechte (neue/entzogene Freigabe, Baum auf andere
 * Fläche verschoben, …), ändert sich access_hash. Der Client holt dann alles
 * ab Cursor 0 neu und entfernt fremde Daten, die nicht mehr geliefert werden.
 */

export type Access = {
  meadows: Map<string, AccessRole>;
  trees: Map<string, AccessRole>;
  varieties: Set<string>;
  hash: string;
};

const better = (a: AccessRole | undefined, b: AccessRole) => (a === 'edit' ? 'edit' : b);

export async function computeAccess(userId: string): Promise<Access> {
  const shares = await db.execute<{ scope: 'meadow' | 'tree'; scope_id: string; role: 'read' | 'edit' }>(
    sql`SELECT scope, scope_id, role FROM shares WHERE target_user_id = ${userId}`,
  );
  const meadows = new Map<string, AccessRole>();
  const treeShares = new Map<string, AccessRole>();
  for (const s of shares) {
    if (s.scope === 'meadow') meadows.set(s.scope_id, better(meadows.get(s.scope_id), s.role));
    else treeShares.set(s.scope_id, better(treeShares.get(s.scope_id), s.role));
  }
  const trees = new Map<string, AccessRole>();
  const meadowIds = [...meadows.keys()];
  const treeIds = [...treeShares.keys()];
  if (meadowIds.length || treeIds.length) {
    const rows = await db.execute<{ id: string; meadow_id: string | null }>(sql`
      SELECT id, meadow_id FROM trees WHERE owner_id <> ${userId} AND (
        ${meadowIds.length ? sql`meadow_id IN ${inList(meadowIds)}` : sql`false`} OR ${treeIds.length ? sql`id IN ${inList(treeIds)}` : sql`false`})`);
    for (const t of rows) {
      let role: AccessRole | undefined;
      if (t.meadow_id && meadows.has(t.meadow_id)) role = meadows.get(t.meadow_id);
      if (treeShares.has(t.id)) role = role ? better(role, treeShares.get(t.id) as AccessRole) : treeShares.get(t.id);
      if (role) trees.set(t.id, role);
    }
  }
  const foreignTrees = [...trees.keys()];
  const vrows = await db.execute<{ variety_id: string }>(sql`
    SELECT DISTINCT g.variety_id FROM grafts g JOIN varieties v ON v.id = g.variety_id
    WHERE g.variety_id IS NOT NULL AND v.owner_id IS NOT NULL AND v.owner_id <> ${userId}
      AND (g.owner_id = ${userId} ${foreignTrees.length ? sql`OR g.tree_id IN ${inList(foreignTrees)}` : sql``})`);
  const varieties = new Set(vrows.map((r) => r.variety_id).filter((id) => !id.startsWith(BUILTIN_VARIETY_PREFIX)));
  const parts = [
    ...[...meadows].map(([id, r]) => `m:${id}:${r}`),
    ...[...trees].map(([id, r]) => `t:${id}:${r}`),
    ...[...varieties].map((id) => `v:${id}`),
  ].sort();
  return { meadows, trees, varieties, hash: createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16) };
}

function inList(ids: string[]): SQL {
  return sql`(${sql.join(
    ids.map((i) => sql`${i}`),
    sql`, `,
  )})`;
}

function visibleWhere(table: SyncTable, userId: string, a: Access): SQL {
  const mine = sql`owner_id = ${userId}`;
  const or = (ids: string[], col: string) => (ids.length ? sql`OR ${sql.identifier(col)} IN ${inList(ids)}` : sql``);
  switch (table) {
    case 'meadows':
      return sql`(${mine} ${or([...a.meadows.keys()], 'id')})`;
    case 'varieties':
      return sql`(${mine} ${or([...a.varieties], 'id')})`;
    case 'trees':
      return sql`(${mine} ${or([...a.trees.keys()], 'id')})`;
    case 'tasks':
      return sql`(${mine} ${or([...a.trees.keys()], 'tree_id')} ${or([...a.meadows.keys()], 'meadow_id')})`;
    default:
      return sql`(${mine} ${or([...a.trees.keys()], 'tree_id')})`;
  }
}

/** Interne Spalten nicht an den Client geben, Rollen ergänzen. */
function toPulled(table: SyncTable, r: Record<string, unknown>, userId: string, a: Access): PulledRow {
  const row: Record<string, unknown> = { ...r };
  if (table === 'meadows') row.role = row.owner_id === userId ? 'owner' : (a.meadows.get(row.id as string) ?? 'read');
  if (table === 'trees') {
    row.role = row.owner_id === userId ? 'owner' : (a.trees.get(row.id as string) ?? 'read');
    // Fläche, die der Empfänger nicht sehen darf, nicht referenzieren
    if (row.owner_id !== userId && row.meadow_id && !a.meadows.has(row.meadow_id as string)) row.meadow_id = null;
  }
  if (table === 'photos') {
    row.has_file = row.file_key != null;
    delete row.file_key;
    delete row.file_mime;
    delete row.file_size;
  }
  return row as PulledRow;
}

/**
 * @param dataVersion Datenstand des Clients (fehlt bei App ≤ 1.1.0 = 1): Für
 *   ältere Clients werden unbekannte Werte nur in der Antwort abgebildet.
 */
export async function pull(userId: string, cursor: number, clientHash: string | null, limit = 1000, dataVersion: number = SYNC_DATA_VERSION): Promise<PullResponse> {
  const access = await computeAccess(userId);
  if (cursor > 0 && clientHash !== access.hash) {
    return { reset: true, changes: [], cursor: 0, more: true, access_hash: access.hash, users: {} };
  }
  const all: { table: SyncTable; row: Record<string, unknown> }[] = [];
  let more = false;
  // Ältere Clients bekommen Tabellen, die sie nicht kennen, gar nicht erst
  for (const table of syncTablesFor(dataVersion)) {
    const rows = await db.execute<Record<string, unknown>>(
      sql`SELECT * FROM ${sql.identifier(table)} WHERE server_seq > ${cursor} AND ${visibleWhere(table, userId, access)} ORDER BY server_seq LIMIT ${limit + 1}`,
    );
    if (rows.length > limit) more = true;
    for (const row of rows) all.push({ table, row });
  }
  all.sort((x, y) => (x.row.server_seq as number) - (y.row.server_seq as number));
  if (all.length > limit) more = true;
  const page = all.slice(0, limit);
  const newCursor = page.length ? (page[page.length - 1].row.server_seq as number) : cursor;

  const userIds = new Set<string>();
  for (const { row } of page) {
    if (row.owner_id) userIds.add(row.owner_id as string);
    if (row.created_by) userIds.add(row.created_by as string);
  }
  const users: PullResponse['users'] = {};
  if (userIds.size) {
    const rows = await db.execute<{ id: string; username: string; display_name: string }>(sql`SELECT id, username, display_name FROM users WHERE id IN ${inList([...userIds])}`);
    for (const u of rows) users[u.id] = { username: u.username, display_name: u.display_name };
  }
  return {
    changes: page.map(({ table, row }) => ({ table, row: downgradePulledRow(table, toPulled(table, row, userId, access), dataVersion) })),
    cursor: newCursor,
    more,
    access_hash: access.hash,
    users,
  };
}
