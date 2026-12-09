import * as Network from 'expo-network';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import {
  addDirty,
  isBuiltinVarietyId,
  isRetryResult,
  JSON_FIELDS,
  mergeIncoming,
  META_FIELDS,
  PARENT_UNKNOWN_MESSAGE,
  parseDirty,
  PUSH_BATCH_SIZE,
  PushBatchBuilder,
  SYNC_DATA_VERSION,
  SYNC_FIELDS,
  SYNC_PROTOCOL_VERSION,
  SYNC_TABLES,
  serializeDirty,
  type PullResponse,
  type PushChange,
  type PushResponse,
  type SyncTable,
} from '@pomokat/shared';
import { getDb } from '@/db/db';
import { getSettings, setSetting } from '@/db/repo';
import { shortId } from '@/lib/id';
import { notifyChange, subscribeChanges } from '@/lib/store';
import { api, CloudError, clearTokens, hasTokens } from './cloudAuth';
import { processUploadQueue } from './uploadQueue';

/**
 * Synchronisation App ⇄ PomoKat-Cloud (Verfahren siehe web/README.md).
 *  1. Push: Zeilen mit dirty-Markierung, nur geänderte Felder. Bestätigt der
 *     Server, wird dirty gelöscht – aber nur, wenn local_rev unverändert ist
 *     (sonst wurde während des Uploads weiter bearbeitet).
 *  2. Pull: Änderungen ab Cursor. Lokal noch nicht hochgeladene Felder
 *     bleiben erhalten (LWW pro Feld), Server-Löschungen gewinnen.
 *  3. Meldet der Server reset (Freigaben geändert), wird ab Cursor 0 neu
 *     geholt und fremde Daten, die nicht mehr kommen, werden entfernt.
 */

type Row = Record<string, unknown>;

/** Lokale Zusatzspalten, die der Server liefert, die aber nie zurückgeschickt werden. */
const EXTRA_COLS: Record<SyncTable, string[]> = {
  meadows: ['owner_id', 'role', 'owner_name'],
  trees: ['owner_id', 'role', 'owner_name'],
  varieties: ['owner_id', 'is_custom'],
  grafts: ['owner_id', 'created_by', 'user_name'],
  determinations: ['owner_id', 'created_by', 'user_name'],
  logs: ['owner_id', 'created_by', 'user_name'],
  photos: ['owner_id', 'created_by', 'user_name', 'remote_file'],
  tasks: ['owner_id', 'created_by', 'user_name'],
};

export type SyncState = { running: boolean; lastSyncAt: string; lastError: string; pending: number; loggedIn: boolean };

let state: SyncState = { running: false, lastSyncAt: '', lastError: '', pending: 0, loggedIn: false };
const stateListeners = new Set<(s: SyncState) => void>();
function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  stateListeners.forEach((l) => l(state));
}

export function useSyncState(): SyncState {
  const [s, setS] = useState(state);
  useEffect(() => {
    stateListeners.add(setS);
    return () => {
      stateListeners.delete(setS);
    };
  }, []);
  return s;
}

export async function countPending(): Promise<number> {
  const db = await getDb();
  let n = 0;
  for (const t of SYNC_TABLES) {
    const r = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM ${t} WHERE dirty IS NOT NULL`);
    n += r?.c ?? 0;
  }
  return n;
}

function toWire(table: SyncTable, row: Row, dirty: '*' | string[]): Row {
  const fields = dirty === '*' ? [...SYNC_FIELDS[table], ...META_FIELDS] : [...dirty.filter((f) => SYNC_FIELDS[table].includes(f) || (META_FIELDS as readonly string[]).includes(f)), 'updated_at'];
  const out: Row = {};
  for (const f of fields) {
    if (!(f in row)) continue;
    let v = row[f];
    if (JSON_FIELDS.has(f) && typeof v === 'string') {
      try {
        v = JSON.parse(v);
      } catch {
        v = null;
      }
    }
    out[f] = v;
  }
  return out;
}

/** Maximale Zahl an Push-Runden pro Sync (je Runde höchstens PUSH_BATCH_SIZE Änderungen). */
const MAX_PUSH_ROUNDS = 200;
/** Zeilen, die je Abfrage gelesen werden, während ein Paket gefüllt wird. */
const SCAN_PAGE = 500;

/** Lokal neue Zeilen, die noch nicht auf dem Server sind (dirty, ohne server_seq). */
async function pendingParents(): Promise<Partial<Record<SyncTable, Set<string>>>> {
  const db = await getDb();
  const out: Partial<Record<SyncTable, Set<string>>> = {};
  for (const t of ['meadows', 'varieties', 'trees', 'grafts', 'logs'] as const) {
    const rows = await db.getAllAsync<{ id: string }>(`SELECT id FROM ${t} WHERE dirty IS NOT NULL AND server_seq IS NULL`);
    out[t] = new Set(rows.map((r) => r.id).filter((id) => !(t === 'varieties' && isBuiltinVarietyId(id))));
  }
  return out;
}

/**
 * Ein Push-Paket zusammenstellen: höchstens PUSH_BATCH_SIZE Änderungen (Server
 * nimmt bis MAX_PUSH an), Eltern vor Kindern. Kinder, deren Elternzeile noch
 * nicht hochgeladen ist und nicht im Paket steht, warten auf eine spätere Runde.
 */
async function buildBatch(skip: Set<string>): Promise<{ change: PushChange; rev: number }[]> {
  const db = await getDb();
  const builder = new PushBatchBuilder(await pendingParents(), PUSH_BATCH_SIZE, skip);
  const revs = new Map<string, number>();
  for (const table of SYNC_TABLES) {
    let offset = 0;
    while (!builder.full) {
      const rows = await db.getAllAsync<Row>(`SELECT * FROM ${table} WHERE dirty IS NOT NULL ORDER BY created_at, id LIMIT ? OFFSET ?`, [SCAN_PAGE, offset]);
      let cleared = 0; // Zeilen, deren dirty hier gelöscht wird, fallen aus der Abfrage → Offset korrigieren
      for (const r of rows) {
        if (builder.full) break;
        const id = r.id as string;
        const dirty = parseDirty(r.dirty as string);
        const nothingToSend = !dirty || (table === 'varieties' && isBuiltinVarietyId(id));
        const fields = nothingToSend ? null : toWire(table, r, dirty);
        // !fields: keine Änderung bzw. mitgelieferte Sorte; sonst nur lokale Felder geändert (z. B. upload_status)
        if (!fields || (Object.keys(fields).length <= 1 && dirty !== '*')) {
          const res = await db.runAsync(`UPDATE ${table} SET dirty = NULL WHERE id = ? AND local_rev = ?`, [id, r.local_rev as number]);
          cleared += res.changes;
          continue;
        }
        if (builder.offer({ table, id, fields }) === 'added') revs.set(`${table}:${id}`, r.local_rev as number);
      }
      if (rows.length < SCAN_PAGE) break;
      offset += SCAN_PAGE - cleared;
    }
    if (builder.full) break;
  }
  return builder.changes.map((change) => ({ change, rev: revs.get(`${change.table}:${change.id}`) ?? 0 }));
}

/**
 * Lohnt ein erneuter Versuch? Bei „Baum unbekannt“ nur, wenn der Baum lokal neu
 * ist und selbst noch auf den Upload wartet – sonst kommt er nie an.
 */
async function worthRetrying(change: PushChange, message: string | undefined): Promise<boolean> {
  if (message !== PARENT_UNKNOWN_MESSAGE) return true; // z. B. vorübergehender Serverfehler
  const treeId = change.fields.tree_id;
  if (typeof treeId !== 'string') return false;
  const db = await getDb();
  const t = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM trees WHERE id = ? AND dirty IS NOT NULL AND server_seq IS NULL`, [treeId]);
  return (t?.c ?? 0) > 0;
}

async function pushAll(url: string): Promise<{ problems: string[] }> {
  const db = await getDb();
  const problems: string[] = [];
  let needsFullResync = false;
  // In diesem Lauf nicht erneut senden ('retry' – Eltern fehlen noch auf dem Server)
  const skip = new Set<string>();
  for (let round = 0; round < MAX_PUSH_ROUNDS; round++) {
    const batch = await buildBatch(skip);
    if (!batch.length) break;
    const res = await api<PushResponse>(url, '/api/v1/sync/push', { method: 'POST', body: JSON.stringify({ protocol: SYNC_PROTOCOL_VERSION, data_version: SYNC_DATA_VERSION, changes: batch.map((b) => b.change) }) });
    const byKey = new Map(batch.map((b) => [`${b.change.table}:${b.change.id}`, b]));
    for (const r of res.results) {
      const key = `${r.table}:${r.id}`;
      const sent = byKey.get(key);
      const rev = sent?.rev ?? 0;
      if (r.status === 'ok') {
        await db.runAsync(`UPDATE ${r.table} SET server_seq = ?, dirty = NULL WHERE id = ? AND local_rev = ?`, [r.server_seq ?? null, r.id, rev]);
        await db.runAsync(`UPDATE ${r.table} SET server_seq = ? WHERE id = ?`, [r.server_seq ?? null, r.id]);
        if (r.fix) {
          for (const [k, v] of Object.entries(r.fix)) {
            if (!SYNC_FIELDS[r.table].includes(k)) continue;
            await db.runAsync(`UPDATE ${r.table} SET ${k} = ? WHERE id = ?`, [v as string | number | null, r.id]);
          }
        }
      } else if (r.status === 'deleted') {
        // Löschung auf dem Server hat Vorrang
        const ts = new Date().toISOString();
        await db.runAsync(`UPDATE ${r.table} SET deleted_at = COALESCE(deleted_at, ?), dirty = NULL WHERE id = ?`, [ts, r.id]);
      } else if (isRetryResult(r) && (!sent || (await worthRetrying(sent.change, r.message)))) {
        // Eltern (noch) unbekannt bzw. vorübergehender Fehler: Änderung behalten, beim nächsten Sync erneut
        skip.add(key);
      } else {
        // forbidden / invalid: Änderung verwerfen und Serverstand neu holen
        await db.runAsync(`UPDATE ${r.table} SET dirty = NULL WHERE id = ?`, [r.id]);
        // Foto ohne Platz in der Cloud: nicht ewig als „wartet auf Upload“ führen
        if (r.table === 'photos') await db.runAsync(`UPDATE photos SET upload_status = 'local_only' WHERE id = ? AND upload_status = 'pending'`, [r.id]);
        problems.push(r.status === 'forbidden' ? 'Eine Änderung an geteilten Daten war nicht erlaubt und wurde verworfen.' : `Eine Änderung wurde vom Server abgelehnt${r.message ? ` (${r.message})` : ''}.`);
        needsFullResync = true;
      }
    }
  }
  if (needsFullResync) await setSetting('syncAccessHash', '', true);
  return { problems };
}

/**
 * Eingehender Baum mit einer short_id, die lokal schon ein anderer Baum trägt
 * (zufällige Kollision mit einem noch nicht hochgeladenen Baum): Der lokale Baum
 * bekommt eine neue Kurz-ID, die beim nächsten Push mitgeht.
 */
async function freeShortId(sid: string, incomingId: string) {
  const db = await getDb();
  const local = await db.getFirstAsync<{ id: string; dirty: string | null; server_seq: number | null }>(`SELECT id, dirty, server_seq FROM trees WHERE short_id = ? AND id <> ?`, [sid, incomingId]);
  if (!local) return;
  let fresh = shortId();
  for (let i = 0; i < 20 && (await db.getFirstAsync(`SELECT 1 FROM trees WHERE short_id = ?`, [fresh])); i++) fresh = shortId(i < 10 ? undefined : 6);
  const dirty = local.server_seq == null ? serializeDirty(addDirty(parseDirty(local.dirty), ['short_id'])) : local.dirty;
  await db.runAsync(`UPDATE trees SET short_id = ?, dirty = ?, local_rev = local_rev + 1 WHERE id = ?`, [fresh, dirty, local.id]);
}

async function applyPage(page: PullResponse, myId: string, seen: Set<string> | null) {
  const db = await getDb();
  const order = new Map(SYNC_TABLES.map((t, i) => [t, i]));
  const changes = [...page.changes].sort((a, b) => order.get(a.table)! - order.get(b.table)!);
  // Eltern können in späteren Seiten folgen → Fremdschlüssel während des Abgleichs nicht prüfen
  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    await db.withTransactionAsync(async () => {
      for (const { table, row } of changes) {
        if (!(SYNC_TABLES as readonly string[]).includes(table)) continue;
        seen?.add(`${table}:${row.id}`);
        const local = await db.getFirstAsync<{ dirty: string | null }>(`SELECT dirty FROM ${table} WHERE id = ?`, [row.id]);
        const merged = mergeIncoming(table, row, local ? { dirty: parseDirty(local.dirty) } : null);
        if (merged.action === 'skip') continue;
        const meta: Row = { server_seq: row.server_seq };
        for (const c of EXTRA_COLS[table]) {
          if (c === 'owner_name') meta.owner_name = row.owner_id && row.owner_id !== myId ? (page.users[row.owner_id as string]?.display_name ?? null) : null;
          else if (c === 'remote_file') meta.remote_file = row.has_file ? 1 : 0;
          else if (c in row) meta[c] = row[c];
        }
        const data: Row = { ...merged.fields, ...meta };
        if (merged.action === 'delete') data.dirty = null;
        for (const k of Object.keys(data)) if (JSON_FIELDS.has(k)) data[k] = JSON.stringify(data[k] ?? null);
        const keys = Object.keys(data);
        if (merged.action === 'insert') {
          if (table === 'photos') {
            data.uri = '';
            data.upload_status = 'uploaded';
            keys.push('uri', 'upload_status');
          }
          if (table === 'trees' && typeof data.short_id === 'string') await freeShortId(data.short_id, row.id);
          // Reines INSERT (kein REPLACE): Ein UNIQUE-Konflikt darf nie eine lokale Zeile samt Kindern löschen
          await db.runAsync(`INSERT INTO ${table} (id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`, [row.id, ...keys.map((k) => data[k] as string | number | null)]);
        } else {
          await db.runAsync(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => data[k] as string | number | null), row.id]);
        }
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }
}

/** Nach einem Neuabgleich: fremde Daten entfernen, die der Server nicht mehr liefert (Freigabe entzogen). */
async function purgeForeign(myId: string, seen: Set<string>) {
  const db = await getDb();
  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    for (const table of [...SYNC_TABLES].reverse()) {
      const rows = await db.getAllAsync<{ id: string }>(`SELECT id FROM ${table} WHERE owner_id IS NOT NULL AND owner_id <> ?`, [myId]);
      for (const r of rows) if (!seen.has(`${table}:${r.id}`)) await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, [r.id]);
    }
    // Bäume, deren Fläche nicht mehr sichtbar ist
    await db.runAsync(`UPDATE trees SET meadow_id = NULL WHERE meadow_id IS NOT NULL AND meadow_id NOT IN (SELECT id FROM meadows)`);
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }
}

async function pullAll(url: string, myId: string) {
  const s = await getSettings();
  let cursor = Number(s.syncCursor) || 0;
  let hash = s.syncAccessHash;
  let seen: Set<string> | null = cursor === 0 ? new Set() : null;
  for (let i = 0; i < 1000; i++) {
    const page = await api<PullResponse>(url, `/api/v1/sync/pull?cursor=${cursor}&access_hash=${encodeURIComponent(hash)}&limit=1000&data_version=${SYNC_DATA_VERSION}`);
    if (page.reset) {
      cursor = 0;
      hash = page.access_hash;
      seen = new Set();
      continue;
    }
    await applyPage(page, myId, seen);
    cursor = page.cursor;
    hash = page.access_hash;
    await setSetting('syncCursor', String(cursor), true);
    await setSetting('syncAccessHash', hash, true);
    if (!page.more) break;
  }
  if (seen) await purgeForeign(myId, seen);
}

let running: Promise<void> | null = null;
let again = false;

/** Jetzt synchronisieren (läuft höchstens einmal gleichzeitig). */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function syncOnce() {
  const s = await getSettings();
  if (!s.cloudUrl || !s.accountId || !(await hasTokens())) {
    setState({ loggedIn: false, pending: await countPending().catch(() => 0) });
    return;
  }
  const net = await Network.getNetworkStateAsync().catch(() => null);
  if (net && net.isConnected === false) {
    setState({ loggedIn: true, lastError: 'Offline – Synchronisation folgt automatisch.', pending: await countPending() });
    return;
  }
  setState({ running: true, loggedIn: true });
  try {
    const { problems } = await pushAll(s.cloudUrl);
    await pullAll(s.cloudUrl, s.accountId);
    const ts = new Date().toISOString();
    await setSetting('lastSyncAt', ts, true);
    await setSetting('lastSyncError', problems[0] ?? '', true);
    setState({ lastSyncAt: ts, lastError: problems[0] ?? '' });
    notifyChange();
    processUploadQueue().catch(() => {});
  } catch (e) {
    const msg = e instanceof CloudError ? e.message : 'Synchronisation fehlgeschlagen.';
    if (e instanceof CloudError && e.status === 401) {
      await clearTokens();
      setState({ loggedIn: false });
    }
    await setSetting('lastSyncError', msg, true);
    setState({ lastError: msg });
    console.warn('[Sync]', e);
  } finally {
    setState({ running: false, pending: await countPending().catch(() => 0) });
  }
}

/**
 * Hintergrund-Sync: beim Start, bei Netzwechsel und nach Änderungen
 * (entprellt, nur wenn wirklich etwas aussteht). Zusätzlich manuell.
 */
export function startSyncWatcher(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  getSettings()
    .then(async (s) => {
      setState({ lastSyncAt: s.lastSyncAt, lastError: s.lastSyncError, loggedIn: !!s.accountId && (await hasTokens()), pending: await countPending() });
      syncNow().catch(() => {});
    })
    .catch(() => {});
  const net = Network.addNetworkStateListener((n) => {
    if (n.isConnected) syncNow().catch(() => {});
  });
  const unsub = subscribeChanges(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      const pending = await countPending().catch(() => 0);
      setState({ pending });
      if (pending && state.loggedIn && !state.running) syncNow().catch(() => {});
    }, Platform.OS === 'web' ? 3000 : 8000);
  });
  return () => {
    net.remove();
    unsub();
    if (timer) clearTimeout(timer);
  };
}
