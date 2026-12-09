import type { AccessRole } from './types';

/**
 * Sync-Protokoll zwischen App und PomoKat-Cloud.
 *
 * Verfahren (ausführlich in web/README.md):
 * - Jede Zeile hat eine UUID. Der Server vergibt bei jeder Änderung eine
 *   monoton steigende Änderungsnummer `server_seq`. Der Client merkt sich den
 *   höchsten gesehenen Wert als Cursor und holt beim Pull nur Neueres.
 * - Lokale Änderungen erkennt der Client über eine Liste geänderter Felder
 *   (`dirty`) und einen Revisionszähler (`local_rev`) je Zeile – nicht über
 *   Uhrzeiten (Uhrabweichung!).
 * - Konflikte: Last-Write-Wins pro Feld in der Reihenfolge, in der der Server
 *   die Änderungen erhält. Der Client schickt nur die geänderten Felder.
 *   Beim Pull behält der Client lokal geänderte, noch nicht hochgeladene
 *   Felder; sie überschreiben den Serverstand beim nächsten Push.
 * - Löschungen haben Vorrang: Eine gelöschte Zeile wird durch spätere
 *   Änderungen nicht wiederbelebt.
 * - Rechte prüft der Server bei jedem Push.
 */

export const SYNC_PROTOCOL_VERSION = 1;

/** Reihenfolge = Abhängigkeiten (Eltern vor Kindern). */
export const SYNC_TABLES = ['meadows', 'varieties', 'trees', 'grafts', 'logs', 'photos'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

/** Felder, die ein Client je Tabelle schreiben darf (zusätzlich created_at/updated_at/deleted_at). */
export const SYNC_FIELDS: Record<SyncTable, readonly string[]> = {
  meadows: ['name', 'notes', 'owner_info', 'polygon', 'color', 'visibility', 'self_pick'],
  varieties: ['name', 'synonyms', 'ripening_month', 'eating_ripeness', 'taste', 'usage'],
  trees: [
    'short_id', 'meadow_id', 'label', 'lat', 'lng', 'position_source', 'gps_accuracy', 'planting_year', 'stem_form',
    'rootstock', 'notes', 'sponsorship', 'visibility', 'self_pick',
  ],
  grafts: [
    'tree_id', 'variety_id', 'working_name', 'graft_year', 'crown_section', 'status', 'determined_at', 'determined_by',
    'determination_notes', 'is_main',
  ],
  logs: ['tree_id', 'graft_id', 'type', 'date', 'bonitur', 'kg', 'duration_min', 'notes', 'author'],
  photos: ['tree_id', 'graft_id', 'log_id', 'kind', 'taken_at', 'caption'],
};

export const META_FIELDS = ['created_at', 'updated_at', 'deleted_at'] as const;

/** Felder, die als JSON (Objekt/Array) übertragen werden. In SQLite als Text gespeichert. */
export const JSON_FIELDS = new Set(['polygon', 'visibility']);

export type Dirty = '*' | string[] | null;

/** Liest die gespeicherte dirty-Spalte ('*' = ganze Zeile neu, sonst JSON-Liste). */
export function parseDirty(s: string | null | undefined): Dirty {
  if (!s) return null;
  if (s === '*') return '*';
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) && v.length ? v.map(String) : null;
  } catch {
    return '*';
  }
}

export function serializeDirty(d: Dirty): string | null {
  if (!d) return null;
  if (d === '*') return '*';
  return d.length ? JSON.stringify([...new Set(d)].sort()) : null;
}

/** Fügt geänderte Felder hinzu. */
export function addDirty(prev: Dirty, fields: string[]): Dirty {
  if (prev === '*') return '*';
  const set = new Set(prev ?? []);
  for (const f of fields) if (f !== 'updated_at' && f !== 'id') set.add(f);
  return set.size ? [...set].sort() : prev;
}

export type PushChange = {
  table: SyncTable;
  id: string;
  /** Nur geänderte Felder (bzw. alle bei neuen Zeilen). JSON-Felder als Objekt. */
  fields: Record<string, unknown>;
};

export type PushStatus = 'ok' | 'deleted' | 'forbidden' | 'invalid';

export type PushResult = {
  table: SyncTable;
  id: string;
  status: PushStatus;
  server_seq?: number;
  /** Vom Server korrigierte Werte, z. B. neue short_id nach Kollision. */
  fix?: Record<string, unknown>;
  message?: string;
};

export type PushRequest = { protocol: number; changes: PushChange[] };
export type PushResponse = { results: PushResult[] };

/**
 * Eine Zeile beim Pull. Enthält alle Sync-Felder plus Server-Metadaten:
 * server_seq, owner_id, role (meadows/trees), created_by/user_name (grafts/logs/photos),
 * has_file (photos), is_custom (varieties).
 */
export type PulledRow = Record<string, unknown> & {
  id: string;
  server_seq: number;
  deleted_at: string | null;
  owner_id?: string;
  role?: AccessRole;
};

export type PullResponse = {
  /** true: Zugriffsrechte haben sich geändert – Client muss ab Cursor 0 komplett neu holen. */
  reset?: boolean;
  changes: { table: SyncTable; row: PulledRow }[];
  cursor: number;
  more: boolean;
  access_hash: string;
  /** Anzeigenamen der beteiligten Nutzer (Eigentümer geteilter Daten, Autoren). */
  users: Record<string, { username: string; display_name: string }>;
};

/**
 * Pull-Merge pro Feld: Welche Werte einer eingehenden Zeile übernimmt der Client?
 * - Server-Löschung gewinnt immer.
 * - Lokal geänderte (dirty) Felder bleiben erhalten, alle anderen kommen vom Server.
 * - '*' (lokal neu/komplett geändert): nur Löschung und Server-Metadaten übernehmen.
 */
export function mergeIncoming(
  table: SyncTable,
  incoming: Record<string, unknown>,
  local: { dirty: Dirty } | null,
): { action: 'insert' | 'update' | 'delete' | 'skip'; fields: Record<string, unknown> } {
  const deleted = incoming.deleted_at != null;
  if (!local) {
    if (deleted) return { action: 'skip', fields: {} };
    return { action: 'insert', fields: pick(incoming, [...SYNC_FIELDS[table], ...META_FIELDS]) };
  }
  if (deleted) return { action: 'delete', fields: { deleted_at: incoming.deleted_at, updated_at: incoming.updated_at } };
  const dirty = local.dirty;
  if (dirty === '*') return { action: 'update', fields: {} };
  const keep = new Set(dirty ?? []);
  const fields = pick(
    incoming,
    [...SYNC_FIELDS[table], 'updated_at'].filter((f) => !keep.has(f)),
  );
  return { action: 'update', fields };
}

function pick(o: Record<string, unknown>, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in o) out[k] = o[k];
  return out;
}

/** Auth-API (App-Login). */
export type LoginRequest = { identifier: string; password: string; device_name?: string };
export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  /** Sekunden bis zum Ablauf des Access-Tokens. */
  expires_in: number;
  user: AccountInfo;
};

export type AccountInfo = {
  id: string;
  username: string;
  display_name: string;
  email: string;
};

export type InstanceInfo = {
  name: string;
  version: string;
  signup_enabled: boolean;
  signup_url: string;
  protocol: number;
};
