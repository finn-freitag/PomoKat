import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { BUILTIN_VARIETY_PREFIX, SYNC_TABLES, type ProfileSettings, type VisibilityOverride, type WorkRow } from '@pomokat/shared';
import { getDb } from '@/db/db';
import { getSettings, setSetting } from '@/db/repo';
import { notifyChange } from '@/lib/store';
import { api, authHeader, fetchInstance, loginRequest, logoutRequest, normalizeUrl } from './cloudAuth';
import { deletePhotoFile } from './photos';
import { syncNow } from './sync';

/** Standard-Server (vorbelegbar über app.json → expo.extra.defaultCloudUrl). */
export const DEFAULT_CLOUD_URL: string = (Constants.expoConfig?.extra as { defaultCloudUrl?: string } | undefined)?.defaultCloudUrl ?? '';

/** Anzahl lokaler Datensätze, die noch nie mit einem Konto synchronisiert wurden. */
export async function countLocalData(): Promise<number> {
  const db = await getDb();
  let n = 0;
  for (const t of ['meadows', 'trees', 'logs', 'photos', 'grafts']) {
    const r = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM ${t} WHERE server_seq IS NULL AND deleted_at IS NULL`);
    n += r?.c ?? 0;
  }
  const v = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM varieties WHERE server_seq IS NULL AND is_custom = 1 AND deleted_at IS NULL`);
  return n + (v?.c ?? 0);
}

export async function signupUrl(serverUrl: string) {
  const url = normalizeUrl(serverUrl);
  const info = await fetchInstance(url);
  return info.signup_enabled ? info.signup_url : null;
}

/** Schritt 1: anmelden. Gibt zurück, wie viele lokale Datensätze übernommen werden könnten. */
export async function login(serverUrl: string, identifier: string, password: string): Promise<{ localCount: number }> {
  const url = normalizeUrl(serverUrl);
  await fetchInstance(url);
  const device = `PomoKat-App (${Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'})`;
  const t = await loginRequest(url, identifier.trim(), password, device);
  const prev = await getSettings();
  // Anderes Konto oder anderer Server als zuletzt: Sync-Zustand zurücksetzen
  if (prev.accountId !== t.user.id || prev.cloudUrl !== url) {
    await setSetting('syncCursor', '0', true);
    await setSetting('syncAccessHash', '', true);
  }
  await setSetting('cloudUrl', url, true);
  await setSetting('accountId', t.user.id, true);
  await setSetting('accountUsername', t.user.username, true);
  await setSetting('accountName', t.user.display_name, true);
  await setSetting('accountEmail', t.user.email, true);
  if (!prev.userName) await setSetting('userName', t.user.display_name, true);
  notifyChange();
  return { localCount: await countLocalData() };
}

/** Schritt 2 beim ersten Login: lokale Daten ins Konto übernehmen (alles als geändert markieren) oder verwerfen. */
export async function finishFirstLogin(takeOver: boolean) {
  const db = await getDb();
  if (takeOver) {
    for (const t of SYNC_TABLES) {
      await db.runAsync(`UPDATE ${t} SET dirty = '*' WHERE server_seq IS NULL ${t === 'varieties' ? `AND id NOT LIKE '${BUILTIN_VARIETY_PREFIX}%'` : ''}`);
    }
  } else {
    await wipeLocalData(false);
  }
  await refreshAccount();
  await syncNow();
}

/** Lokale Fachdaten löschen (mitgelieferte Sorten bleiben). `foreignOnly`: nur fremde (geteilte) Daten. */
async function wipeLocalData(foreignOnly: boolean, myId?: string) {
  const db = await getDb();
  const cond = foreignOnly ? `owner_id IS NOT NULL AND owner_id <> '${(myId ?? '').replace(/'/g, '')}'` : '1 = 1';
  const photos = await db.getAllAsync<{ uri: string }>(`SELECT uri FROM photos WHERE ${cond}`);
  for (const p of photos) if (p.uri) deletePhotoFile(p.uri);
  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    for (const t of [...SYNC_TABLES].reverse()) {
      await db.runAsync(`DELETE FROM ${t} WHERE ${cond} ${t === 'varieties' ? `AND id NOT LIKE '${BUILTIN_VARIETY_PREFIX}%'` : ''}`);
    }
    if (foreignOnly) await db.runAsync(`UPDATE trees SET meadow_id = NULL WHERE meadow_id IS NOT NULL AND meadow_id NOT IN (SELECT id FROM meadows)`);
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }
}

/** Abmelden: lokale Daten behalten (eigene bleiben lokal, geteilte werden entfernt) oder ganz löschen. */
export async function logout(keepLocal: boolean) {
  const s = await getSettings();
  if (s.cloudUrl) await logoutRequest(s.cloudUrl);
  const db = await getDb();
  if (keepLocal) {
    await wipeLocalData(true, s.accountId);
    // Eigene Daten werden wieder rein lokal; beim nächsten Login fragt die App erneut nach der Übernahme
    for (const t of SYNC_TABLES) {
      await db.runAsync(`UPDATE ${t} SET server_seq = NULL, dirty = NULL, owner_id = NULL ${t === 'meadows' || t === 'trees' ? ', role = NULL, owner_name = NULL' : ''}`);
    }
    await db.runAsync(`UPDATE photos SET upload_status = 'pending' WHERE uri <> '' AND upload_status = 'uploaded'`);
  } else {
    await wipeLocalData(false);
  }
  for (const k of ['accountId', 'accountUsername', 'accountName', 'accountEmail', 'accountVisibility', 'lastSyncAt', 'lastSyncError'] as const) await setSetting(k, '', true);
  await setSetting('syncCursor', '0', true);
  await setSetting('syncAccessHash', '', true);
  notifyChange();
}

export async function cloud() {
  const s = await getSettings();
  if (!s.cloudUrl || !s.accountId) throw new Error('Nicht angemeldet');
  return s.cloudUrl;
}

/** Konto-Infos und Konto-Sichtbarkeit aus der Cloud holen. */
export async function refreshAccount() {
  const url = await cloud();
  const me = await api<{ username: string; display_name: string; email: string; default_visibility: VisibilityOverride }>(url, '/api/v1/me');
  await setSetting('accountUsername', me.username, true);
  await setSetting('accountName', me.display_name, true);
  await setSetting('accountEmail', me.email, true);
  await setSetting('accountVisibility', JSON.stringify(me.default_visibility ?? null), true);
  notifyChange();
  return me;
}

export async function saveAccountVisibility(v: VisibilityOverride) {
  const url = await cloud();
  await api(url, '/api/v1/me', { method: 'PATCH', body: JSON.stringify({ default_visibility: v ?? {} }) });
  await setSetting('accountVisibility', JSON.stringify(v ?? null));
}

export async function getProfile(): Promise<ProfileSettings> {
  return api<ProfileSettings>(await cloud(), '/api/v1/profile');
}

export async function saveProfile(p: ProfileSettings): Promise<ProfileSettings> {
  return api<ProfileSettings>(await cloud(), '/api/v1/profile', { method: 'PUT', body: JSON.stringify(p) });
}

export type ShareInfo = { id: string; scope: 'meadow' | 'tree'; scope_id: string; scope_name: string | null; role: 'read' | 'edit'; owner_id: string; owner_username: string; owner_name: string; target_user_id: string; target_username: string; target_name: string };
export type SharesData = { given: ShareInfo[]; received: ShareInfo[]; targets: { scope: 'meadow' | 'tree'; id: string; name: string }[] };

export async function getShares(): Promise<SharesData> {
  return api<SharesData>(await cloud(), '/api/v1/shares');
}

export async function createShare(scope: 'meadow' | 'tree', scopeId: string, username: string, role: 'read' | 'edit') {
  await api(await cloud(), '/api/v1/shares', { method: 'POST', body: JSON.stringify({ scope, scope_id: scopeId, username, role }) });
  syncNow().catch(() => {});
}

export async function updateShareRole(id: string, role: 'read' | 'edit') {
  await api(await cloud(), `/api/v1/shares/${id}`, { method: 'PATCH', body: JSON.stringify({ role }) });
}

export async function removeShare(id: string) {
  await api(await cloud(), `/api/v1/shares/${id}`, { method: 'DELETE' });
  syncNow().catch(() => {});
}

export async function getWork(year: number): Promise<{ year: string; rows: WorkRow[]; total_minutes: number }> {
  return api(await cloud(), `/api/v1/work?year=${year}`);
}

/** QR-Plaketten als PDF von der Cloud holen und teilen (z. B. an eine Druckerei). */
export async function sharePlaquesPdf(opts: { treeIds?: string[]; meadowId?: string; layout: 'single' | 'sheet' }) {
  const url = await cloud();
  const q = opts.treeIds?.length ? `ids=${opts.treeIds.join(',')}` : opts.meadowId ? `meadow=${opts.meadowId}` : 'all=1';
  const full = `${url}/api/v1/plaques?${q}&format=pdf&layout=${opts.layout}`;
  const headers = await authHeader(url);
  if (Platform.OS === 'web') {
    const res = await fetch(full, { headers });
    if (!res.ok) throw new Error('Plaketten konnten nicht erzeugt werden.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await res.blob());
    a.download = 'pomokat-plaketten.pdf';
    a.click();
    return;
  }
  const dest = new File(Paths.cache, `pomokat-plaketten-${Date.now()}.pdf`);
  const file = await File.downloadFileAsync(full, dest, { headers, idempotent: true });
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'QR-Plaketten' });
}

export async function profileUrl() {
  const s = await getSettings();
  return s.cloudUrl && s.accountUsername ? `${s.cloudUrl}/${s.accountUsername}` : null;
}
