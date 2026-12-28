import {
  addDirty,
  graftFieldsFromDeterminations,
  isBuiltinVarietyId,
  parseDirty,
  resolveSelfPick,
  serializeDirty,
  splitMinutes,
  type ExportGraft,
  type PollinationTree,
  type ReportLog,
  DEFAULT_TILE_SOURCE,
} from '@pomokat/shared';

import { CUT_TYPES, MEADOW_COLORS, notGoneSql, statusFromRank, statusRankSql } from '@/domain/constants';
import { canEdit } from '@/domain/types';
import type {
  CareLog,
  CareTask,
  Damages,
  Determination,
  DeterminationStatus,
  Graft,
  HabitatFeature,
  GraftWithVariety,
  LogType,
  Meadow,
  OfflineRegion,
  Photo,
  PhotoKind,
  TaskWithTarget,
  Tree,
  TreeSummary,
  Variety,
  VisibilityOverride,
} from '@/domain/types';
import { pointInPolygon, type LatLng } from '@/lib/geo';
import { shortId, uuid } from '@/lib/id';
import { notifyChange } from '@/lib/store';
import { getDb } from './db';

type Row = Record<string, any>;
type SqlParam = string | number | null;

const now = () => new Date().toISOString();
const NOT_DELETED = 'deleted_at IS NULL';

function parseJson<T>(s: unknown, fallback: T): T {
  if (typeof s !== 'string' || !s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

/**
 * Änderungsverfolgung für die Synchronisation: Neue Zeilen bekommen dirty = '*',
 * Änderungen sammeln die geänderten Feldnamen; local_rev zählt jede Änderung.
 * (Sync-Code schreibt direkt per SQL und setzt dirty dort selbst.)
 */
async function insert(table: string, data: Row) {
  const db = await getDb();
  data = { ...data, dirty: '*', local_rev: 1 };
  const keys = Object.keys(data);
  await db.runAsync(
    `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
    keys.map((k) => data[k] as SqlParam),
  );
}

async function update(table: string, id: string, patch: Row) {
  const db = await getDb();
  const cur = await db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE id = ?`, [id]);
  if (!cur) return;
  // Nur tatsächlich geänderte Felder zählen – Formulare speichern oft alle Felder,
  // unveränderte dürfen beim Sync keine fremden Änderungen überschreiben (LWW pro Feld).
  const changed = Object.keys(patch).filter((k) => (patch[k] ?? null) !== (cur[k] ?? null));
  if (!changed.length) return;
  const data: Row = Object.fromEntries(changed.map((k) => [k, patch[k]]));
  data.updated_at = now();
  data.dirty = serializeDirty(addDirty(parseDirty(cur.dirty as string | null), changed));
  const keys = Object.keys(data);
  await db.runAsync(
    `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')}, local_rev = local_rev + 1 WHERE id = ?`,
    [...keys.map((k) => data[k] as SqlParam), id],
  );
}

async function softDelete(table: string, where: string, params: SqlParam[]) {
  const db = await getDb();
  const ts = now();
  const rows = await db.getAllAsync<{ id: string }>(`SELECT id FROM ${table} WHERE ${where} AND ${NOT_DELETED}`, params);
  for (const r of rows) await update(table, r.id, { deleted_at: ts });
}

function newSyncFields() {
  const ts = now();
  return { id: uuid(), created_at: ts, updated_at: ts, deleted_at: null };
}

// ───────────────────────── Einstellungen ─────────────────────────

export type Settings = {
  userName: string;
  tileSource: string;
  customTileUrl: string;
  uploadWifiOnly: boolean;
  showOfflineOverlay: boolean;
  cloudUrl: string;
  lastMapView: string; // JSON {lat,lng,zoom}
  // Cloud-Konto und Sync-Zustand (Tokens liegen in expo-secure-store)
  accountId: string;
  accountUsername: string;
  accountName: string;
  accountEmail: string;
  accountVisibility: string; // JSON VisibilityOverride des Kontos
  syncCursor: string;
  syncAccessHash: string;
  lastSyncAt: string;
  lastSyncError: string;
  onboardingDone: boolean;
  demoMeadowId: string;
};

const DEFAULT_SETTINGS: Settings = {
  userName: '',
  tileSource: DEFAULT_TILE_SOURCE,
  customTileUrl: '',
  uploadWifiOnly: true,
  showOfflineOverlay: false,
  cloudUrl: '',
  lastMapView: '',
  accountId: '',
  accountUsername: '',
  accountName: '',
  accountEmail: '',
  accountVisibility: '',
  syncCursor: '0',
  syncAccessHash: '',
  lastSyncAt: '',
  lastSyncError: '',
  onboardingDone: false,
  demoMeadowId: '',
};

export async function getSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (!(r.key in s)) continue;
    const def = (DEFAULT_SETTINGS as Row)[r.key];
    (s as Row)[r.key] = typeof def === 'boolean' ? r.value === '1' : r.value;
  }
  return s;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K], silent = false) {
  const db = await getDb();
  const v = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, v]);
  if (!silent) notifyChange();
}

// ───────────────────────── Flächen / Wiesen ─────────────────────────

function toMeadow(r: Row): Meadow {
  return {
    ...(r as Meadow),
    polygon: parseJson<LatLng[]>(r.polygon, []),
    visibility: parseJson<VisibilityOverride>(r.visibility, null),
  };
}

/**
 * Beteiligte für einen Eintrag: Ohne Cloud-Konto steht der eigene Name im
 * Freitext; mit Konto trägt der Server den Anzeigenamen als user_name ein –
 * der App-Name würde sonst als zusätzliche (Phantom-)Person zählen.
 */
export function authorWithSelf(s: Pick<Settings, 'accountId' | 'userName'>, others: string | null | undefined): string | null {
  return [s.accountId ? null : s.userName.trim(), (others ?? '').trim()].filter(Boolean).join(', ') || null;
}

/** Konto-Sichtbarkeit (geerbt von Flächen ohne eigene Einstellung). */
export async function getAccountVisibility(): Promise<VisibilityOverride> {
  return parseJson<VisibilityOverride>((await getSettings()).accountVisibility, null);
}

export type MeadowSummary = Meadow & { tree_count: number };

export async function listMeadows(): Promise<MeadowSummary[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    `SELECT m.*, (SELECT COUNT(*) FROM trees t WHERE t.meadow_id = m.id AND t.deleted_at IS NULL AND ${notGoneSql('t.tree_status')}) AS tree_count
     FROM meadows m WHERE m.${NOT_DELETED} ORDER BY m.name COLLATE NOCASE`,
  );
  return rows.map((r) => ({ ...toMeadow(r), tree_count: r.tree_count }));
}

export async function getMeadow(id: string): Promise<Meadow | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Row>(`SELECT * FROM meadows WHERE id = ?`, [id]);
  return r ? toMeadow(r) : null;
}

export async function createMeadow(polygon: LatLng[], name?: string): Promise<string> {
  const db = await getDb();
  const count = (await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM meadows`))?.c ?? 0;
  const f = newSyncFields();
  await insert('meadows', {
    ...f,
    name: name ?? `Fläche ${count + 1}`,
    polygon: JSON.stringify(polygon),
    color: MEADOW_COLORS[count % MEADOW_COLORS.length],
    visibility: 'null', // erbt vom Konto (Standard: privat)
    self_pick: 0,
  });
  // Bereits vorhandene Bäume ohne Fläche, die innerhalb liegen, automatisch zuordnen
  if (polygon.length >= 3) {
    const loose = await db.getAllAsync<Row>(`SELECT id, lat, lng FROM trees WHERE meadow_id IS NULL AND lat IS NOT NULL AND ${NOT_DELETED}`);
    for (const t of loose) {
      if (pointInPolygon({ lat: t.lat, lng: t.lng }, polygon)) await update('trees', t.id, { meadow_id: f.id });
    }
  }
  notifyChange();
  return f.id;
}

export async function updateMeadow(id: string, patch: Partial<Omit<Meadow, 'id'>>) {
  const data: Row = { ...patch };
  if (patch.polygon) data.polygon = JSON.stringify(patch.polygon);
  if ('visibility' in patch) data.visibility = JSON.stringify(patch.visibility ?? null);
  await update('meadows', id, data);
  notifyChange();
}

export async function deleteMeadow(id: string) {
  const db = await getDb();
  await softDelete('meadows', 'id = ?', [id]);
  await softDelete('tasks', 'meadow_id = ?', [id]);
  // Bäume bleiben erhalten, verlieren nur die Zuordnung
  const trees = await db.getAllAsync<{ id: string }>(`SELECT id FROM trees WHERE meadow_id = ?`, [id]);
  for (const t of trees) await update('trees', t.id, { meadow_id: null });
  notifyChange();
}

// ───────────────────────── Bäume ─────────────────────────

function toTree(r: Row): Tree {
  return {
    ...(r as Tree),
    visibility: r.visibility ? parseJson<VisibilityOverride>(r.visibility, null) : null,
    species: r.species || 'apfel',
    tree_status: r.tree_status || 'lebend',
    planting_year_estimated: r.planting_year_estimated ?? 0,
    damages: r.damages ? parseJson<Damages | null>(r.damages, null) : null,
    habitat: r.habitat ? parseJson<HabitatFeature[] | null>(r.habitat, null) : null,
  };
}

/** JSON-Felder des Baums für SQLite serialisieren (leer = NULL). */
function treeJson(data: Row, patch: NewTree) {
  if ('damages' in patch) data.damages = patch.damages && Object.keys(patch.damages).length ? JSON.stringify(patch.damages) : null;
  if ('habitat' in patch) data.habitat = patch.habitat?.length ? JSON.stringify(patch.habitat) : null;
}

const STATUS_RANK_SQL = statusRankSql('g.status');
const CUT_LIST = CUT_TYPES.map((t) => `'${t}'`).join(',');

const SUMMARY_SQL = `
  SELECT t.*, m.name AS meadow_name, m.self_pick AS meadow_self_pick,
    (SELECT group_concat(n, ', ') FROM (
       SELECT COALESCE(v.name, g.working_name, 'Unbestimmte Sorte') AS n FROM grafts g
       LEFT JOIN varieties v ON v.id = g.variety_id
       WHERE g.tree_id = t.id AND g.deleted_at IS NULL ORDER BY g.is_main DESC, g.created_at)) AS varieties,
    (SELECT group_concat(v.synonyms, ', ') FROM grafts g JOIN varieties v ON v.id = g.variety_id
       WHERE g.tree_id = t.id AND g.deleted_at IS NULL AND v.synonyms IS NOT NULL AND v.synonyms <> '') AS variety_synonyms,
    (SELECT MIN(${STATUS_RANK_SQL}) FROM grafts g WHERE g.tree_id = t.id AND g.deleted_at IS NULL) AS worst_rank,
    (SELECT COUNT(*) FROM grafts g WHERE g.tree_id = t.id AND g.deleted_at IS NULL) AS graft_count,
    (SELECT group_concat(v.ripening_month) FROM grafts g JOIN varieties v ON v.id = g.variety_id
       WHERE g.tree_id = t.id AND g.deleted_at IS NULL AND v.ripening_month IS NOT NULL) AS ripening_months,
    (SELECT MAX(date) FROM logs l WHERE l.tree_id = t.id AND l.deleted_at IS NULL AND l.type IN (${CUT_LIST})) AS last_cut,
    (SELECT MAX(date) FROM logs l WHERE l.tree_id = t.id AND l.deleted_at IS NULL) AS last_log,
    (SELECT COUNT(*) FROM photos p WHERE p.tree_id = t.id AND p.deleted_at IS NULL) AS photo_count
  FROM trees t LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
  WHERE t.deleted_at IS NULL`;

function toSummary(r: Row): TreeSummary {
  return {
    ...toTree(r),
    meadow_name: r.meadow_name,
    meadow_self_pick: r.meadow_self_pick,
    pick_allowed: resolveSelfPick(r.meadow_self_pick, r.self_pick),
    varieties: r.varieties,
    variety_synonyms: r.variety_synonyms ?? null,
    worst_status: statusFromRank(r.worst_rank),
    graft_count: r.graft_count,
    ripening_months: r.ripening_months ? String(r.ripening_months).split(',').map(Number) : [],
    last_cut: r.last_cut,
    last_log: r.last_log,
    photo_count: r.photo_count,
  };
}

export async function listTreeSummaries(meadowId?: string): Promise<TreeSummary[]> {
  const db = await getDb();
  const rows = meadowId
    ? await db.getAllAsync<Row>(`${SUMMARY_SQL} AND t.meadow_id = ? ORDER BY t.label COLLATE NOCASE, t.created_at`, [meadowId])
    : await db.getAllAsync<Row>(`${SUMMARY_SQL} ORDER BY m.name COLLATE NOCASE, t.label COLLATE NOCASE, t.created_at`);
  return rows.map(toSummary);
}

export async function getTreeSummary(id: string): Promise<TreeSummary | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Row>(`${SUMMARY_SQL} AND t.id = ?`, [id]);
  return r ? toSummary(r) : null;
}

/** Sucht einen lokalen Baum anhand seiner Kurz-ID (QR-Plakette) oder UUID – komplett offline. */
export async function findTreeByShortIdOrId(code: string): Promise<TreeSummary | null> {
  const clean = code.trim();
  if (!clean) return null;
  const db = await getDb();
  const r = await db.getFirstAsync<Row>(
    `${SUMMARY_SQL} AND (LOWER(t.short_id) = LOWER(?) OR LOWER(t.id) = LOWER(?))`,
    [clean, clean],
  );
  return r ? toSummary(r) : null;
}

export async function getTree(id: string): Promise<Tree | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Row>(`SELECT * FROM trees WHERE id = ?`, [id]);
  return r ? toTree(r) : null;
}

/**
 * Ordnet einen Punkt der passenden Wiese zu (Punkt-in-Polygon). Nur Wiesen mit
 * Bearbeitungsrecht; mit `ownerOf` zusätzlich nur Wiesen desselben Eigentümers
 * (ein Baum kann nur auf Flächen seines Eigentümers liegen).
 */
export async function findMeadowAt(p: LatLng, ownerOf?: { owner_id: string | null }): Promise<string | null> {
  const meadows = await listMeadows();
  const own = ownerOf ? await ownerKey() : null;
  return (
    meadows.find(
      (m) => canEdit(m) && (!ownerOf || own!(m.owner_id) === own!(ownerOf.owner_id)) && m.polygon.length >= 3 && pointInPolygon(p, m.polygon),
    )?.id ?? null
  );
}

/** Eigentümer vergleichbar machen: lokale Zeilen (owner_id null) gehören dem angemeldeten Konto. */
export async function ownerKey(): Promise<(o: string | null | undefined) => string | null> {
  const me = (await getSettings()).accountId || null;
  return (o) => o ?? me;
}

/** Nächste fortlaufende Nummer: höchste numerische Nummer der nicht gelöschten Bäume + 1. */
async function nextTreeLabel(meadowId: string | null): Promise<string> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ n: number | null }>(
    `SELECT MAX(CAST(label AS INTEGER)) AS n FROM trees
     WHERE ${meadowId ? 'meadow_id = ?' : 'meadow_id IS NULL'} AND ${NOT_DELETED}
       AND label <> '' AND label NOT GLOB '*[^0-9]*' AND length(label) <= 9`,
    meadowId ? [meadowId] : [],
  );
  return String((r?.n ?? 0) + 1);
}

/** Position eines Baums ändern und dabei die Fläche neu bestimmen (falls der Punkt in einer liegt). */
export async function moveTree(id: string, pos: Pick<Tree, 'lat' | 'lng'> & Partial<Pick<Tree, 'position_source' | 'gps_accuracy'>>) {
  const tree = await getTree(id);
  if (!tree) return;
  const patch: NewTree = { ...pos };
  if (pos.lat != null && pos.lng != null) {
    const m = await findMeadowAt({ lat: pos.lat, lng: pos.lng }, tree);
    if (m && m !== tree.meadow_id) patch.meadow_id = m;
  }
  await updateTree(id, patch);
}

export type NewTree = Partial<Omit<Tree, 'id' | 'short_id' | 'created_at' | 'updated_at' | 'deleted_at' | 'owner_id' | 'owner_name' | 'role'>>;

export async function createTree(data: NewTree): Promise<string> {
  const db = await getDb();
  const f = newSyncFields();
  let meadowId = data.meadow_id ?? null;
  if (!meadowId && data.lat != null && data.lng != null) meadowId = await findMeadowAt({ lat: data.lat, lng: data.lng });

  // Fortlaufende Nummer pro Wiese vorschlagen
  const label = data.label || (await nextTreeLabel(meadowId));

  let sid = shortId();
  while (await db.getFirstAsync(`SELECT 1 FROM trees WHERE short_id = ?`, [sid])) sid = shortId();

  await insert('trees', {
    ...f,
    short_id: sid,
    meadow_id: meadowId,
    label,
    lat: data.lat ?? null,
    lng: data.lng ?? null,
    position_source: data.position_source ?? null,
    gps_accuracy: data.gps_accuracy ?? null,
    planting_year: data.planting_year ?? null,
    stem_form: data.stem_form ?? 'hochstamm',
    crown_form: data.crown_form ?? null,
    rootstock: data.rootstock ?? null,
    notes: data.notes ?? null,
    sponsorship: data.sponsorship ?? null,
    visibility: data.visibility ? JSON.stringify(data.visibility) : null,
    self_pick: data.self_pick ?? null,
    species: data.species ?? 'apfel',
    tree_status: data.tree_status ?? 'lebend',
    planting_year_estimated: data.planting_year_estimated ?? 0,
  });
  notifyChange();
  return f.id;
}

export async function updateTree(id: string, patch: NewTree) {
  const data: Row = { ...patch };
  if ('visibility' in patch) data.visibility = patch.visibility ? JSON.stringify(patch.visibility) : null;
  treeJson(data, patch);
  await update('trees', id, data);
  notifyChange();
}

export async function deleteTree(id: string) {
  await softDelete('trees', 'id = ?', [id]);
  await softDelete('grafts', 'tree_id = ?', [id]);
  await softDelete('determinations', 'tree_id = ?', [id]);
  await softDelete('logs', 'tree_id = ?', [id]);
  await softDelete('photos', 'tree_id = ?', [id]);
  await softDelete('tasks', 'tree_id = ?', [id]);
  notifyChange();
}

// ───────────────────────── Sorten ─────────────────────────

export async function listVarieties(): Promise<Variety[]> {
  const db = await getDb();
  return db.getAllAsync<Variety>(`SELECT * FROM varieties WHERE ${NOT_DELETED} ORDER BY name COLLATE NOCASE`);
}

export async function getVariety(id: string): Promise<Variety | null> {
  const db = await getDb();
  return db.getFirstAsync<Variety>(`SELECT * FROM varieties WHERE id = ?`, [id]);
}

export async function createVariety(data: Partial<Variety> & { name: string }): Promise<string> {
  const f = newSyncFields();
  await insert('varieties', {
    ...f,
    name: data.name.trim(),
    synonyms: data.synonyms ?? null,
    ripening_month: data.ripening_month ?? null,
    eating_ripeness: data.eating_ripeness ?? null,
    taste: data.taste ?? null,
    usage: data.usage ?? null,
    species: data.species ?? 'apfel',
    notes: data.notes ?? null,
    bloom: data.bloom ?? null,
    ploidy: data.ploidy ?? null,
    is_custom: 1,
  });
  notifyChange();
  return f.id;
}

/** Darf diese Sorte hier bearbeitet werden? Nur eigene (bzw. lokale) Sorten – mitgelieferte und fremde nicht. */
export function canEditVariety(v: Pick<Variety, 'id' | 'is_custom'> & { owner_id?: string | null }, accountId: string): boolean {
  if (isBuiltinVarietyId(v.id) || !v.is_custom) return false;
  return v.owner_id == null || v.owner_id === accountId;
}

/** Speichert eine eigene Sorte; false, wenn sie schreibgeschützt ist (mitgeliefert oder fremd). */
export async function updateVariety(id: string, patch: Partial<Variety>): Promise<boolean> {
  const v = await getVariety(id);
  if (!v || !canEditVariety(v, (await getSettings()).accountId)) return false;
  await update('varieties', id, patch);
  notifyChange();
  return true;
}

// ───────────────────────── Sorten am Baum (Veredelungen) ─────────────────────────

const GRAFT_SQL = `
  SELECT g.*, v.name AS variety_name, v.species AS variety_species, v.notes AS variety_notes, v.ripening_month, v.taste
  FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id
  WHERE g.deleted_at IS NULL`;

export async function listGrafts(treeId: string): Promise<GraftWithVariety[]> {
  const db = await getDb();
  return db.getAllAsync<GraftWithVariety>(`${GRAFT_SQL} AND g.tree_id = ? ORDER BY g.is_main DESC, g.created_at`, [treeId]);
}

export async function getGraft(id: string): Promise<GraftWithVariety | null> {
  const db = await getDb();
  return db.getFirstAsync<GraftWithVariety>(`${GRAFT_SQL} AND g.id = ?`, [id]);
}

export type NewGraft = Partial<Omit<Graft, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>> & { tree_id: string };

export async function createGraft(data: NewGraft): Promise<string> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM grafts WHERE tree_id = ? AND ${NOT_DELETED}`, [data.tree_id]);
  const f = newSyncFields();
  await insert('grafts', {
    ...f,
    tree_id: data.tree_id,
    variety_id: data.variety_id ?? null,
    working_name: data.working_name ?? null,
    graft_year: data.graft_year ?? null,
    crown_section: data.crown_section ?? null,
    status: data.status ?? 'unbestimmt',
    determined_at: data.determined_at ?? null,
    determined_by: data.determined_by ?? null,
    determination_notes: data.determination_notes ?? null,
    is_main: data.is_main ?? (existing?.c ? 0 : 1),
  });
  if (data.is_main === 1) await demoteOtherMains(data.tree_id, f.id);
  await adoptVarietySpecies(data.tree_id, f.id, data.variety_id);
  notifyChange();
  return f.id;
}

/** Nur eine Hauptsorte pro Baum: andere Hauptsorten zurückstufen (über update(), damit es synchronisiert wird). */
async function demoteOtherMains(treeId: string, keepId: string) {
  const db = await getDb();
  const others = await db.getAllAsync<{ id: string }>(`SELECT id FROM grafts WHERE tree_id = ? AND id <> ? AND is_main = 1 AND ${NOT_DELETED}`, [treeId, keepId]);
  for (const o of others) await update('grafts', o.id, { is_main: 0 });
}

/**
 * Obstart des Baums an die gewählte Sorte anpassen, solange keine andere Sorte
 * am Baum die bisherige Art bestätigt (wie in der Cloud).
 */
async function adoptVarietySpecies(treeId: string, graftId: string, varietyId: string | null | undefined) {
  if (!varietyId) return;
  const db = await getDb();
  const r = await db.getFirstAsync<{ v_species: string; t_species: string; same: number }>(
    `SELECT v.species AS v_species, t.species AS t_species,
       (SELECT COUNT(*) FROM grafts g JOIN varieties v2 ON v2.id = g.variety_id
         WHERE g.tree_id = t.id AND g.id <> ? AND g.deleted_at IS NULL AND v2.species = t.species) AS same
     FROM varieties v, trees t WHERE v.id = ? AND t.id = ?`,
    [graftId, varietyId, treeId],
  );
  if (r && r.v_species !== r.t_species && !r.same) await update('trees', treeId, { species: r.v_species });
}

export async function updateGraft(id: string, patch: Partial<Graft>) {
  await update('grafts', id, patch);
  if (patch.variety_id) {
    const db = await getDb();
    const g = await db.getFirstAsync<{ tree_id: string }>(`SELECT tree_id FROM grafts WHERE id = ?`, [id]);
    if (g) await adoptVarietySpecies(g.tree_id, id, patch.variety_id);
  }
  if (patch.is_main === 1) {
    const db = await getDb();
    const g = await db.getFirstAsync<{ tree_id: string }>(`SELECT tree_id FROM grafts WHERE id = ?`, [id]);
    if (g) await demoteOtherMains(g.tree_id, id);
  }
  notifyChange();
}

export async function deleteGraft(id: string) {
  await softDelete('grafts', 'id = ?', [id]);
  await softDelete('determinations', 'graft_id = ?', [id]);
  notifyChange();
}

// ───────────────────────── Pflege- & Ertragslogs ─────────────────────────

export type NewLog = {
  tree_id: string;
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

export async function addLog(data: NewLog): Promise<string> {
  const f = newSyncFields();
  await insert('logs', {
    ...f,
    tree_id: data.tree_id,
    graft_id: data.graft_id ?? null,
    type: data.type,
    date: data.date,
    bonitur: data.bonitur ?? null,
    kg: data.kg ?? null,
    amount: data.amount ?? null,
    unit: data.unit ?? null,
    duration_min: data.duration_min ?? null,
    notes: data.notes ?? null,
    author: data.author ?? null,
  });
  notifyChange();
  return f.id;
}

/** Sammel-Einsatz: gleiche Maßnahme für viele Bäume auf einmal. */
/**
 * Gleicher Eintrag für viele Bäume. `durations` (optional, je Baum) überschreibt
 * duration_min – so lässt sich eine Gesamtzeit ohne Rundungsverlust verteilen.
 */
export async function addLogsBatch(treeIds: string[], data: Omit<NewLog, 'tree_id'>, durations?: (number | null)[]): Promise<string[]> {
  const db = await getDb();
  const ids: string[] = [];
  await db.withTransactionAsync(async () => {
    for (const [i, treeId] of treeIds.entries()) {
      const f = newSyncFields();
      ids.push(f.id);
      await insert('logs', {
        ...f,
        tree_id: treeId,
        graft_id: null,
        type: data.type,
        date: data.date,
        bonitur: data.bonitur ?? null,
        kg: data.kg ?? null,
        amount: data.amount ?? null,
        unit: data.unit ?? null,
        duration_min: (durations ? durations[i] : data.duration_min) ?? null,
        notes: data.notes ?? null,
        author: data.author ?? null,
      });
    }
  });
  notifyChange();
  return ids;
}

export async function updateLog(id: string, patch: Partial<CareLog>) {
  await update('logs', id, patch);
  notifyChange();
}

export async function deleteLogs(ids: string[]) {
  for (const id of ids) await softDelete('logs', 'id = ?', [id]);
  notifyChange();
}

export async function listLogs(treeId: string): Promise<CareLog[]> {
  const db = await getDb();
  return db.getAllAsync<CareLog>(`SELECT * FROM logs WHERE tree_id = ? AND ${NOT_DELETED} ORDER BY date DESC, created_at DESC`, [treeId]);
}

export type YieldYear = { year: number; bonitur: number | null; kg: number | null };

/** Ertrag je Jahr: höchste Bonitur (Behang) und Summe kg – macht Alternanz sichtbar. */
export async function yieldHistory(treeId: string): Promise<YieldYear[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    `SELECT CAST(substr(date, 1, 4) AS INTEGER) AS year, MAX(bonitur) AS bonitur, SUM(kg) AS kg
     FROM logs WHERE tree_id = ? AND type = 'ertrag' AND ${NOT_DELETED}
     GROUP BY year ORDER BY year`,
    [treeId],
  );
  return rows.map((r) => ({ year: r.year, bonitur: r.bonitur, kg: r.kg }));
}

// ───────────────────────── Bestimmungshistorie ─────────────────────────

export async function listDeterminations(graftId: string): Promise<Determination[]> {
  const db = await getDb();
  return db.getAllAsync<Determination>(
    `SELECT d.*, v.name AS variety_name FROM determinations d LEFT JOIN varieties v ON v.id = d.variety_id
     WHERE d.graft_id = ? AND d.deleted_at IS NULL ORDER BY d.date DESC, d.created_at DESC`,
    [graftId],
  );
}

export type DeterminationInput = {
  date: string;
  determined_by: string | null;
  status: DeterminationStatus;
  variety_id: string | null;
  method: string | null;
  sample_count: number | null;
  notes: string | null;
};

/** Aktuellen Stand der Sorte am Baum aus der Historie ableiten (wie die Cloud). */
async function refreshGraftFromDeterminations(graftId: string, savedId?: string) {
  const db = await getDb();
  const list = await db.getAllAsync<Determination>(`SELECT * FROM determinations WHERE graft_id = ? AND deleted_at IS NULL`, [graftId]);
  await updateGraft(graftId, graftFieldsFromDeterminations(list, savedId));
}

export async function saveDetermination(id: string | null, graftId: string, data: DeterminationInput): Promise<string> {
  const db = await getDb();
  const g = await db.getFirstAsync<{ tree_id: string }>(`SELECT tree_id FROM grafts WHERE id = ?`, [graftId]);
  if (!g) throw new Error('Sorte am Baum nicht gefunden');
  let did = id;
  if (did) await update('determinations', did, { ...data });
  else {
    const f = newSyncFields();
    did = f.id;
    await insert('determinations', { ...f, tree_id: g.tree_id, graft_id: graftId, ...data });
  }
  await refreshGraftFromDeterminations(graftId, did);
  notifyChange();
  return did;
}

export async function deleteDetermination(id: string, graftId: string) {
  await softDelete('determinations', 'id = ?', [id]);
  await refreshGraftFromDeterminations(graftId);
  notifyChange();
}

// ───────────────────────── Pflegeplanung ─────────────────────────

export async function listTasks(filter: { treeId?: string; meadowId?: string; includeDone?: boolean } = {}): Promise<TaskWithTarget[]> {
  const db = await getDb();
  const where = ['k.deleted_at IS NULL', '(k.tree_id IS NULL OR t.deleted_at IS NULL)', '(k.meadow_id IS NULL OR m.deleted_at IS NULL)'];
  const params: SqlParam[] = [];
  if (!filter.includeDone) where.push('k.done_at IS NULL');
  if (filter.treeId) {
    where.push('k.tree_id = ?');
    params.push(filter.treeId);
  }
  if (filter.meadowId) {
    where.push('(k.meadow_id = ? OR t.meadow_id = ?)');
    params.push(filter.meadowId, filter.meadowId);
  }
  return db.getAllAsync<TaskWithTarget>(
    `SELECT k.*, t.label AS tree_label, t.short_id AS tree_short_id, COALESCE(m.name, tm.name) AS meadow_name,
       CASE WHEN k.tree_id IS NOT NULL THEN t.role ELSE m.role END AS role
     FROM tasks k
     LEFT JOIN trees t ON t.id = k.tree_id
     LEFT JOIN meadows tm ON tm.id = t.meadow_id AND tm.deleted_at IS NULL
     LEFT JOIN meadows m ON m.id = k.meadow_id
     WHERE ${where.join(' AND ')}
     ORDER BY k.due, k.created_at`,
    params,
  );
}

export type TaskInput = { tree_id?: string | null; meadow_id?: string | null; type: LogType; due: string; notes?: string | null };

export async function saveTask(id: string | null, data: TaskInput): Promise<string> {
  if (id) {
    await update('tasks', id, { type: data.type, due: data.due, notes: data.notes?.trim() || null });
    notifyChange();
    return id;
  }
  const f = newSyncFields();
  await insert('tasks', {
    ...f,
    tree_id: data.tree_id ?? null,
    meadow_id: data.tree_id ? null : (data.meadow_id ?? null),
    type: data.type,
    due: data.due,
    notes: data.notes?.trim() || null,
    done_at: null,
    done_log_id: null,
  });
  notifyChange();
  return f.id;
}

export async function deleteTask(id: string) {
  await softDelete('tasks', 'id = ?', [id]);
  notifyChange();
}

/**
 * Geplante Maßnahme erledigen: wird zum normalen Eintrag (Flächen-Aufgabe: je
 * lebendem Baum der Fläche einer, Stunden ohne Rundungsverlust verteilt).
 */
export async function completeTask(id: string, data: { date: string; hours: number | null; notes: string | null; author: string | null }): Promise<string[]> {
  const db = await getDb();
  const t = await db.getFirstAsync<CareTask>(`SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL`, [id]);
  if (!t || t.done_at) return [];
  const treeIds = t.tree_id
    ? [t.tree_id]
    : (await db.getAllAsync<{ id: string }>(`SELECT id FROM trees WHERE meadow_id = ? AND ${NOT_DELETED} AND ${notGoneSql('tree_status')} ORDER BY created_at`, [t.meadow_id])).map((r) => r.id);
  const minutes = data.hours ? splitMinutes(data.hours * 60, Math.max(1, treeIds.length)) : undefined;
  const ids = treeIds.length ? await addLogsBatch(treeIds, { type: t.type, date: data.date, notes: data.notes?.trim() || t.notes, author: data.author }, minutes) : [];
  await update('tasks', id, { done_at: data.date, done_log_id: t.tree_id ? (ids[0] ?? null) : null });
  notifyChange();
  return ids;
}

// ───────────────────────── Befruchter, Nachweis, Export ─────────────────────────

/** Lebende Bäume mit Position und Sorten (Ploidie/Blüte) für den Befruchter-Hinweis. */
export async function pollinationTrees(): Promise<PollinationTree[]> {
  const db = await getDb();
  const trees = await db.getAllAsync<Row>(
    `SELECT id, label, lat, lng, species, tree_status FROM trees WHERE ${NOT_DELETED} AND lat IS NOT NULL AND lng IS NOT NULL AND ${notGoneSql('tree_status')}`,
  );
  const grafts = await db.getAllAsync<Row>(
    `SELECT g.tree_id, COALESCE(v.name, g.working_name, 'Unbestimmte Sorte') AS name, v.ploidy, v.bloom
     FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id WHERE g.deleted_at IS NULL`,
  );
  const byTree = new Map<string, { name: string; ploidy: number | null; bloom: string | null }[]>();
  for (const g of grafts) byTree.set(g.tree_id, [...(byTree.get(g.tree_id) ?? []), { name: g.name, ploidy: g.ploidy ?? null, bloom: g.bloom ?? null }]);
  return trees.map((t) => ({ id: t.id, label: t.label, lat: t.lat, lng: t.lng, species: t.species, tree_status: t.tree_status, varieties: byTree.get(t.id) ?? [] }));
}

/** Einträge einer Fläche im Zeitraum (Maßnahmennachweis). */
export async function meadowReportLogs(meadowId: string, from: string | null, to: string | null): Promise<ReportLog[]> {
  const db = await getDb();
  const params: SqlParam[] = [meadowId];
  let range = '';
  if (from) {
    range += ' AND l.date >= ?';
    params.push(from);
  }
  if (to) {
    range += ' AND l.date <= ?';
    params.push(to);
  }
  return db.getAllAsync<ReportLog>(
    `SELECT l.date, l.type, l.tree_id, t.short_id, t.label, t.species, l.duration_min, l.kg, l.amount, l.unit, l.bonitur, l.author, l.user_name, l.notes,
       (SELECT group_concat(n, ', ') FROM (SELECT COALESCE(v.name, g.working_name, 'Unbestimmte Sorte') AS n FROM grafts g
          LEFT JOIN varieties v ON v.id = g.variety_id WHERE g.tree_id = t.id AND g.deleted_at IS NULL ORDER BY g.is_main DESC, g.created_at)) AS varieties
     FROM logs l JOIN trees t ON t.id = l.tree_id AND t.deleted_at IS NULL
     WHERE l.deleted_at IS NULL AND t.meadow_id = ?${range}
     ORDER BY l.date, t.label COLLATE NOCASE`,
    params,
  );
}

/** Eine Zeile je Sorte am Baum (Kartierungs-Export). */
export async function exportGrafts(): Promise<ExportGraft[]> {
  const db = await getDb();
  return db.getAllAsync<ExportGraft>(
    `SELECT t.id AS tree_id, t.short_id, t.label, m.name AS meadow_name, t.species, t.tree_status, t.planting_year, t.stem_form, t.lat, t.lng,
       t.position_source, t.gps_accuracy, v.name AS variety_name, v.synonyms, v.bloom, v.ploidy, g.working_name, g.is_main, g.graft_year,
       g.crown_section, g.status, g.determined_at, g.determined_by, g.determination_notes,
       (SELECT COUNT(*) FROM determinations d WHERE d.graft_id = g.id AND d.deleted_at IS NULL) AS determination_count,
       (SELECT d.method FROM determinations d WHERE d.graft_id = g.id AND d.deleted_at IS NULL AND d.status = g.status
          ORDER BY d.date DESC, d.created_at DESC LIMIT 1) AS determination_method
     FROM grafts g JOIN trees t ON t.id = g.tree_id AND t.deleted_at IS NULL
     LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
     LEFT JOIN varieties v ON v.id = g.variety_id
     WHERE g.deleted_at IS NULL
     ORDER BY m.name COLLATE NOCASE, t.label COLLATE NOCASE, t.created_at, g.is_main DESC, g.created_at`,
  );
}

// ───────────────────────── Fotos ─────────────────────────

export type NewPhoto = {
  tree_id: string;
  uri: string;
  kind: PhotoKind;
  graft_id?: string | null;
  log_id?: string | null;
  caption?: string | null;
  taken_at?: string;
  upload_status?: Photo['upload_status'];
};

export async function addPhoto(data: NewPhoto): Promise<string> {
  const f = newSyncFields();
  await insert('photos', {
    ...f,
    tree_id: data.tree_id,
    graft_id: data.graft_id ?? null,
    log_id: data.log_id ?? null,
    kind: data.kind,
    uri: data.uri,
    taken_at: data.taken_at ?? f.created_at,
    caption: data.caption ?? null,
    upload_status: data.upload_status ?? 'pending',
  });
  notifyChange();
  return f.id;
}

export async function listPhotos(treeId: string, opts: { graftId?: string } = {}): Promise<Photo[]> {
  const db = await getDb();
  if (opts.graftId) {
    return db.getAllAsync<Photo>(`SELECT * FROM photos WHERE graft_id = ? AND ${NOT_DELETED} ORDER BY taken_at DESC`, [opts.graftId]);
  }
  return db.getAllAsync<Photo>(`SELECT * FROM photos WHERE tree_id = ? AND ${NOT_DELETED} ORDER BY taken_at DESC`, [treeId]);
}

export async function updatePhoto(id: string, patch: Partial<Photo>) {
  await update('photos', id, patch);
  notifyChange();
}

export async function deletePhoto(id: string) {
  await softDelete('photos', 'id = ?', [id]);
  notifyChange();
}

export async function listPendingUploads(): Promise<Photo[]> {
  const db = await getDb();
  return db.getAllAsync<Photo>(`SELECT * FROM photos WHERE upload_status = 'pending' AND uri <> '' AND ${NOT_DELETED} ORDER BY taken_at`);
}

// ───────────────────────── Auswertung / Export ─────────────────────────

export async function getStats() {
  const db = await getDb();
  const alive = notGoneSql('t.tree_status');
  // Abgegangene Bäume (abgestorben/gefällt) zählen nicht mit, nur separat als „gone“
  const r = await db.getFirstAsync<Row>(`
    SELECT
      (SELECT COUNT(*) FROM trees t WHERE t.${NOT_DELETED} AND ${alive}) AS trees,
      (SELECT COUNT(*) FROM trees t WHERE t.${NOT_DELETED} AND NOT ${alive}) AS gone,
      (SELECT COUNT(*) FROM meadows WHERE ${NOT_DELETED}) AS meadows,
      (SELECT COUNT(*) FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.${NOT_DELETED} AND t.${NOT_DELETED} AND ${alive} AND g.status = 'unbestimmt') AS unknown,
      (SELECT COUNT(*) FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.${NOT_DELETED} AND t.${NOT_DELETED} AND ${alive} AND g.status = 'verdacht') AS suspected,
      (SELECT COUNT(*) FROM photos WHERE ${NOT_DELETED} AND upload_status = 'pending') AS pendingPhotos
  `);
  return r as { trees: number; gone: number; meadows: number; unknown: number; suspected: number; pendingPhotos: number };
}

// ───────────────────────── Offline-Kartengebiete (rein lokal) ─────────────────────────

export type SaveOfflineRegionInput = {
  id?: string;
  name: string;
  source_id: string;
  source_name: string;
  north: number;
  south: number;
  east: number;
  west: number;
  min_zoom: number;
  max_zoom: number;
  tile_count: number;
  cached_count: number;
  bytes: number;
  meadow_id?: string | null;
};

export async function listOfflineRegions(): Promise<OfflineRegion[]> {
  const db = await getDb();
  return db.getAllAsync<OfflineRegion>('SELECT * FROM offline_regions ORDER BY updated_at DESC, created_at DESC');
}

export async function getOfflineRegion(id: string): Promise<OfflineRegion | null> {
  const db = await getDb();
  return db.getFirstAsync<OfflineRegion>('SELECT * FROM offline_regions WHERE id = ?', [id]);
}

export async function saveOfflineRegion(input: SaveOfflineRegionInput): Promise<string> {
  const db = await getDb();
  const ts = now();
  const existing = input.id ? await getOfflineRegion(input.id) : null;
  if (existing) {
    await db.runAsync(
      `UPDATE offline_regions
       SET name = ?, source_id = ?, source_name = ?, north = ?, south = ?, east = ?, west = ?,
           min_zoom = ?, max_zoom = ?, tile_count = ?, cached_count = ?, bytes = ?, meadow_id = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.name.trim() || existing.name,
        input.source_id,
        input.source_name,
        input.north,
        input.south,
        input.east,
        input.west,
        input.min_zoom,
        input.max_zoom,
        input.tile_count,
        input.cached_count,
        input.bytes,
        input.meadow_id ?? null,
        ts,
        existing.id,
      ],
    );
    notifyChange();
    return existing.id;
  }
  const id = input.id || uuid();
  await db.runAsync(
    `INSERT INTO offline_regions
       (id, name, source_id, source_name, north, south, east, west, min_zoom, max_zoom, tile_count, cached_count, bytes, meadow_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.name.trim() || 'Offline-Gebiet',
      input.source_id,
      input.source_name,
      input.north,
      input.south,
      input.east,
      input.west,
      input.min_zoom,
      input.max_zoom,
      input.tile_count,
      input.cached_count,
      input.bytes,
      input.meadow_id ?? null,
      ts,
      ts,
    ],
  );
  notifyChange();
  return id;
}

export async function updateOfflineRegionStats(id: string, stats: { tile_count?: number; cached_count: number; bytes: number }) {
  const db = await getDb();
  const ts = now();
  if (stats.tile_count != null) {
    await db.runAsync('UPDATE offline_regions SET tile_count = ?, cached_count = ?, bytes = ?, updated_at = ? WHERE id = ?', [
      stats.tile_count,
      stats.cached_count,
      stats.bytes,
      ts,
      id,
    ]);
  } else {
    await db.runAsync('UPDATE offline_regions SET cached_count = ?, bytes = ?, updated_at = ? WHERE id = ?', [
      stats.cached_count,
      stats.bytes,
      ts,
      id,
    ]);
  }
  notifyChange();
}

export async function deleteOfflineRegion(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM offline_regions WHERE id = ?', [id]);
  notifyChange();
}

export async function clearOfflineRegions() {
  const db = await getDb();
  await db.runAsync('DELETE FROM offline_regions');
  notifyChange();
}
