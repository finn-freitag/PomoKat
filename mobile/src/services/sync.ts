import * as Network from 'expo-network';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import {
  isBuiltinVarietyId,
  JSON_FIELDS,
  mergeIncoming,
  META_FIELDS,
  parseDirty,
  SYNC_FIELDS,
  SYNC_PROTOCOL_VERSION,
  SYNC_TABLES,
  type PullResponse,
  type PushChange,
  type PushResponse,
  type SyncTable,
} from '@pomokat/shared';
import { getDb } from '@/db/db';
import { getSettings, setSetting } from '@/db/repo';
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
  logs: ['owner_id', 'created_by', 'user_name'],
  photos: ['owner_id', 'created_by', 'user_name', 'remote_file'],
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

async function pushAll(url: string): Promise<{ problems: string[] }> {
  const db = await getDb();
  const problems: string[] = [];
  let needsFullResync = false;
  for (let round = 0; round < 20; round++) {
    const batch: { change: PushChange; rev: number }[] = [];
    for (const table of SYNC_TABLES) {
      const rows = await db.getAllAsync<Row>(`SELECT * FROM ${table} WHERE dirty IS NOT NULL ORDER BY created_at LIMIT 400`);
      for (const r of rows) {
        const dirty = parseDirty(r.dirty as string);
        if (!dirty || (table === 'varieties' && isBuiltinVarietyId(r.id as string))) {
          await db.runAsync(`UPDATE ${table} SET dirty = NULL WHERE id = ?`, [r.id as string]);
          continue;
        }
        const fields = toWire(table, r, dirty);
        if (Object.keys(fields).length <= 1 && dirty !== '*') {
          // nur lokale Felder geändert (z. B. upload_status) – nichts zu senden
          await db.runAsync(`UPDATE ${table} SET dirty = NULL WHERE id = ? AND local_rev = ?`, [r.id as string, r.local_rev as number]);
          continue;
        }
        batch.push({ change: { table, id: r.id as string, fields }, rev: r.local_rev as number });
      }
    }
    if (!batch.length) break;
    const res = await api<PushResponse>(url, '/api/v1/sync/push', { method: 'POST', body: JSON.stringify({ protocol: SYNC_PROTOCOL_VERSION, changes: batch.map((b) => b.change) }) });
    const revs = new Map(batch.map((b) => [`${b.change.table}:${b.change.id}`, b.rev]));
    for (const r of res.results) {
      const rev = revs.get(`${r.table}:${r.id}`) ?? 0;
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
      } else {
        // forbidden / invalid: Änderung verwerfen und Serverstand neu holen
        await db.runAsync(`UPDATE ${r.table} SET dirty = NULL WHERE id = ?`, [r.id]);
        problems.push(r.status === 'forbidden' ? 'Eine Änderung an geteilten Daten war nicht erlaubt und wurde verworfen.' : `Eine Änderung wurde vom Server abgelehnt${r.message ? ` (${r.message})` : ''}.`);
        needsFullResync = true;
      }
    }
  }
  if (needsFullResync) await setSetting('syncAccessHash', '', true);
  return { problems };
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
          await db.runAsync(`INSERT OR REPLACE INTO ${table} (id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`, [row.id, ...keys.map((k) => data[k] as string | number | null)]);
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
    const page = await api<PullResponse>(url, `/api/v1/sync/pull?cursor=${cursor}&access_hash=${encodeURIComponent(hash)}&limit=1000`);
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
