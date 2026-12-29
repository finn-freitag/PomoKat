import 'server-only';

import { sql } from 'drizzle-orm';

import {
  CUT_TYPES,
  notGoneSql,
  polygonArea,
  resolveSelfPick,
  statusFromRank,
  statusRankSql,
  type AccessRole,
  type CareState,
  type CrownForm,
  type Damages,
  type HabitatFeature,
  type Species,
  type TreeStatus,
  type DeterminationStatus,
  type ExportGraft,
  type PollinationTree,
  type ReportLog,
  type LatLng,
  type LogType,
  type PhotoKind,
  type StemForm,
  type VisibilityOverride,
} from '@pomokat/shared';
import { db } from '../db';
import { meadowRoleSql, meadowVisibleSql, treeRoleSql, treeVisibleSql } from './access';

/**
 * Lesende Abfragen für die Web-Oberfläche. Alles ist auf die für den Nutzer
 * sichtbaren Daten (eigene + freigegebene) beschränkt.
 */

export type MeadowItem = {
  id: string;
  name: string;
  notes: string | null;
  owner_info: string | null;
  polygon: LatLng[];
  color: string;
  visibility: VisibilityOverride;
  self_pick: number;
  owner_id: string;
  owner_name: string;
  owner_username: string;
  role: AccessRole;
  tree_count: number;
  area: number;
  created_at: string;
  short_id: string | null;
  public_info: string | null;
  parcel: string | null;
  funding_program: string | null;
  contract_number: string | null;
  managed_since: string | null;
};

export async function listMeadows(userId: string): Promise<MeadowItem[]> {
  const rows = await db.execute<Omit<MeadowItem, 'area'>>(sql`
    SELECT m.id, m.name, m.notes, m.owner_info, m.polygon, m.color, m.visibility, m.self_pick, m.owner_id, m.created_at, m.short_id, m.public_info,
      m.parcel, m.funding_program, m.contract_number, m.managed_since,
      u.display_name AS owner_name, u.username AS owner_username, ${meadowRoleSql(userId)} AS role,
      (SELECT COUNT(*)::int FROM trees t WHERE t.meadow_id = m.id AND t.deleted_at IS NULL AND ${sql.raw(notGoneSql('t.tree_status'))}) AS tree_count
    FROM meadows m JOIN users u ON u.id = m.owner_id
    WHERE m.deleted_at IS NULL AND ${meadowVisibleSql(userId)}
    ORDER BY (m.owner_id = ${userId}) DESC, lower(m.name)`);
  return rows.map((r) => ({ ...r, area: polygonArea(r.polygon ?? []) }));
}

export async function getMeadow(userId: string, id: string): Promise<MeadowItem | null> {
  return (await listMeadows(userId)).find((m) => m.id === id) ?? null;
}

export type TreeItem = {
  id: string;
  short_id: string;
  meadow_id: string | null;
  meadow_name: string | null;
  meadow_self_pick: number | null;
  label: string | null;
  lat: number | null;
  lng: number | null;
  position_source: string | null;
  gps_accuracy: number | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  crown_form: CrownForm | null;
  rootstock: string | null;
  notes: string | null;
  sponsorship: string | null;
  visibility: VisibilityOverride;
  self_pick: number | null;
  species: Species;
  tree_status: TreeStatus;
  status_date: string | null;
  vitality: number | null;
  care_state: CareState | null;
  trunk_circumference_cm: number | null;
  trunk_height_cm: number | null;
  tree_height_m: number | null;
  crown_diameter_m: number | null;
  measured_at: string | null;
  planting_year_estimated: number;
  damages: Damages | null;
  habitat: HabitatFeature[] | null;
  owner_id: string;
  owner_name: string;
  owner_username: string;
  role: AccessRole;
  varieties: string | null;
  /** Synonyme der Sorten am Baum (für die Suche) */
  variety_synonyms: string | null;
  worst_status: DeterminationStatus | null;
  graft_count: number;
  ripening_months: number[];
  last_cut: string | null;
  last_log: string | null;
  photo_count: number;
  /** Profilbild des Baums (nur wenn das Foto noch existiert) */
  cover_photo_id: string | null;
  pick_allowed: boolean;
  created_at: string;
  updated_at: string;
};

const CUT_LIST = sql.join(
  CUT_TYPES.map((t) => sql`${t}`),
  sql`, `,
);

function treeSummarySql(userId: string) {
  return sql`
    SELECT t.id, t.short_id, t.meadow_id, t.label, t.lat, t.lng, t.position_source, t.gps_accuracy, t.planting_year, t.stem_form,
      t.crown_form, t.rootstock, t.notes, t.sponsorship, t.visibility, t.self_pick, t.owner_id, t.created_at, t.updated_at,
      t.species, t.tree_status, t.status_date, t.vitality, t.care_state, t.trunk_circumference_cm, t.trunk_height_cm, t.tree_height_m,
      t.crown_diameter_m, t.measured_at, t.planting_year_estimated, t.damages, t.habitat,
      m.name AS meadow_name, m.self_pick AS meadow_self_pick,
      u.display_name AS owner_name, u.username AS owner_username, ${treeRoleSql(userId)} AS role,
      (SELECT string_agg(n, ', ') FROM (
         SELECT COALESCE(v.name, g.working_name, 'Unbestimmte Sorte') AS n FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id
         WHERE g.tree_id = t.id AND g.deleted_at IS NULL ORDER BY g.is_main DESC, g.created_at) x) AS varieties,
      (SELECT string_agg(v.synonyms, ', ') FROM grafts g JOIN varieties v ON v.id = g.variety_id
         WHERE g.tree_id = t.id AND g.deleted_at IS NULL AND v.synonyms IS NOT NULL AND v.synonyms <> '') AS variety_synonyms,
      (SELECT MIN(${sql.raw(statusRankSql('g.status'))}) FROM grafts g WHERE g.tree_id = t.id AND g.deleted_at IS NULL) AS worst_rank,
      (SELECT COUNT(*)::int FROM grafts g WHERE g.tree_id = t.id AND g.deleted_at IS NULL) AS graft_count,
      (SELECT array_agg(DISTINCT v.ripening_month) FROM grafts g JOIN varieties v ON v.id = g.variety_id
         WHERE g.tree_id = t.id AND g.deleted_at IS NULL AND v.ripening_month IS NOT NULL) AS ripening_months,
      (SELECT MAX(date) FROM logs l WHERE l.tree_id = t.id AND l.deleted_at IS NULL AND l.type IN (${CUT_LIST})) AS last_cut,
      (SELECT MAX(date) FROM logs l WHERE l.tree_id = t.id AND l.deleted_at IS NULL) AS last_log,
      (SELECT COUNT(*)::int FROM photos p WHERE p.tree_id = t.id AND p.deleted_at IS NULL) AS photo_count,
      (SELECT p.id FROM photos p WHERE p.id = t.cover_photo_id AND p.tree_id = t.id AND p.deleted_at IS NULL AND p.file_key IS NOT NULL) AS cover_photo_id
    FROM trees t
    JOIN users u ON u.id = t.owner_id
    LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    WHERE t.deleted_at IS NULL AND ${treeVisibleSql(userId)}`;
}

type RawTree = Omit<TreeItem, 'worst_status' | 'pick_allowed'> & { worst_rank: number | null };

function toTree(r: RawTree): TreeItem {
  const { worst_rank, ...rest } = r;
  return {
    ...rest,
    ripening_months: r.ripening_months ?? [],
    worst_status: statusFromRank(worst_rank),
    pick_allowed: resolveSelfPick(r.meadow_self_pick, r.self_pick),
  };
}

export async function listTrees(userId: string, opts: { meadowId?: string } = {}): Promise<TreeItem[]> {
  const rows = await db.execute<RawTree>(sql`${treeSummarySql(userId)}
    ${opts.meadowId ? sql`AND t.meadow_id = ${opts.meadowId}` : sql``}
    ORDER BY lower(m.name) NULLS LAST, lower(t.label) NULLS LAST, t.created_at`);
  return rows.map(toTree);
}

export async function getTree(userId: string, id: string): Promise<TreeItem | null> {
  const rows = await db.execute<RawTree>(sql`${treeSummarySql(userId)} AND t.id = ${id}`);
  return rows[0] ? toTree(rows[0]) : null;
}

export type GraftItem = {
  id: string;
  tree_id: string;
  variety_id: string | null;
  variety_name: string | null;
  variety_species: Species | null;
  variety_notes: string | null;
  ripening_month: number | null;
  eating_ripeness: string | null;
  taste: string | null;
  usage: string | null;
  working_name: string | null;
  graft_year: number | null;
  crown_section: string | null;
  status: DeterminationStatus;
  determined_at: string | null;
  determined_by: string | null;
  determination_notes: string | null;
  is_main: number;
  user_name: string | null;
  created_at: string;
};

export async function listGrafts(treeId: string): Promise<GraftItem[]> {
  return db.execute<GraftItem>(sql`
    SELECT g.*, v.name AS variety_name, v.species AS variety_species, v.notes AS variety_notes, v.ripening_month, v.eating_ripeness, v.taste, v.usage
    FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id
    WHERE g.tree_id = ${treeId} AND g.deleted_at IS NULL ORDER BY g.is_main DESC, g.created_at`) as unknown as Promise<GraftItem[]>;
}

export type DeterminationItem = {
  id: string;
  tree_id: string;
  graft_id: string;
  date: string;
  determined_by: string | null;
  status: DeterminationStatus;
  variety_id: string | null;
  variety_name: string | null;
  method: string | null;
  sample_count: number | null;
  notes: string | null;
  user_name: string | null;
  created_at: string;
};

/** Bestimmungshistorie einer Sorte am Baum (bzw. aller Sorten eines Baums), neueste zuerst. */
export async function listDeterminations(filter: { graftId?: string; treeId?: string }): Promise<DeterminationItem[]> {
  return db.execute<DeterminationItem>(sql`
    SELECT d.id, d.tree_id, d.graft_id, d.date, d.determined_by, d.status, d.variety_id, v.name AS variety_name, d.method, d.sample_count, d.notes, d.user_name, d.created_at
    FROM determinations d LEFT JOIN varieties v ON v.id = d.variety_id
    WHERE d.deleted_at IS NULL ${filter.graftId ? sql`AND d.graft_id = ${filter.graftId}` : sql``} ${filter.treeId ? sql`AND d.tree_id = ${filter.treeId}` : sql``}
    ORDER BY d.date DESC, d.created_at DESC`) as unknown as Promise<DeterminationItem[]>;
}

export type TaskItem = {
  id: string;
  tree_id: string | null;
  meadow_id: string | null;
  type: LogType;
  due: string;
  notes: string | null;
  done_at: string | null;
  done_log_id: string | null;
  user_name: string | null;
  /** Baum: Nummer/Kurz-ID; Fläche: Name */
  tree_label: string | null;
  tree_short_id: string | null;
  meadow_name: string | null;
  role: AccessRole | null;
  created_at: string;
};

/**
 * Geplante Maßnahmen, die der Nutzer sehen darf (eigene bzw. über Freigaben).
 * Baum-Aufgaben abgegangener oder gelöschter Bäume entfallen.
 */
export async function listTasks(userId: string, filter: { treeId?: string; meadowId?: string; includeDone?: boolean } = {}): Promise<TaskItem[]> {
  return db.execute<TaskItem>(sql`
    SELECT k.id, k.tree_id, k.meadow_id, k.type, k.due, k.notes, k.done_at, k.done_log_id, k.user_name, k.created_at,
      t.label AS tree_label, t.short_id AS tree_short_id, COALESCE(m.name, tm.name) AS meadow_name,
      CASE WHEN k.tree_id IS NOT NULL THEN ${treeRoleSql(userId)} ELSE ${meadowRoleSql(userId)} END AS role
    FROM tasks k
    LEFT JOIN trees t ON t.id = k.tree_id
    LEFT JOIN meadows tm ON tm.id = t.meadow_id AND tm.deleted_at IS NULL
    LEFT JOIN meadows m ON m.id = k.meadow_id
    WHERE k.deleted_at IS NULL
      AND (k.tree_id IS NULL OR (t.deleted_at IS NULL AND ${treeVisibleSql(userId)}))
      AND (k.meadow_id IS NULL OR (m.deleted_at IS NULL AND ${meadowVisibleSql(userId)}))
      ${filter.includeDone ? sql`` : sql`AND k.done_at IS NULL`}
      ${filter.treeId ? sql`AND k.tree_id = ${filter.treeId}` : sql``}
      ${filter.meadowId ? sql`AND (k.meadow_id = ${filter.meadowId} OR t.meadow_id = ${filter.meadowId})` : sql``}
    ORDER BY k.due, k.created_at`) as unknown as Promise<TaskItem[]>;
}

/** Bäume mit Sorten (Ploidie/Blüte) für den Befruchter-Hinweis – alle sichtbaren, lebenden Bäume mit Position. */
export async function pollinationTrees(userId: string): Promise<PollinationTree[]> {
  const rows = await db.execute<{ id: string; label: string | null; lat: number; lng: number; species: string; tree_status: string; vs: { name: string; ploidy: number | null; bloom: string | null }[] | null }>(sql`
    SELECT t.id, t.label, t.lat, t.lng, t.species, t.tree_status,
      (SELECT json_agg(json_build_object('name', COALESCE(v.name, g.working_name, 'Unbestimmte Sorte'), 'ploidy', v.ploidy, 'bloom', v.bloom))
         FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id WHERE g.tree_id = t.id AND g.deleted_at IS NULL) AS vs
    FROM trees t WHERE t.deleted_at IS NULL AND t.lat IS NOT NULL AND t.lng IS NOT NULL AND ${sql.raw(notGoneSql('t.tree_status'))} AND ${treeVisibleSql(userId)}`);
  return rows.map((r) => ({ id: r.id, label: r.label, lat: r.lat, lng: r.lng, species: r.species, tree_status: r.tree_status, varieties: r.vs ?? [] }));
}

/** Sorten am Baum für den Kartierungs-Export (eine Zeile je Sorte). */
export async function exportGrafts(userId: string): Promise<ExportGraft[]> {
  return db.execute<ExportGraft>(sql`
    SELECT t.id AS tree_id, t.short_id, t.label, m.name AS meadow_name, t.species, t.tree_status, t.planting_year, t.stem_form, t.lat, t.lng,
      t.position_source, t.gps_accuracy, v.name AS variety_name, v.synonyms, v.bloom, v.ploidy, g.working_name, g.is_main, g.graft_year,
      g.crown_section, g.status, g.determined_at, g.determined_by, g.determination_notes,
      (SELECT COUNT(*)::int FROM determinations d WHERE d.graft_id = g.id AND d.deleted_at IS NULL) AS determination_count,
      (SELECT d.method FROM determinations d WHERE d.graft_id = g.id AND d.deleted_at IS NULL AND d.status = g.status
         ORDER BY d.date DESC, d.created_at DESC LIMIT 1) AS determination_method
    FROM grafts g JOIN trees t ON t.id = g.tree_id AND t.deleted_at IS NULL
    LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    LEFT JOIN varieties v ON v.id = g.variety_id
    WHERE g.deleted_at IS NULL AND ${treeVisibleSql(userId)}
    ORDER BY lower(m.name) NULLS LAST, lower(t.label) NULLS LAST, t.created_at, g.is_main DESC, g.created_at`) as unknown as Promise<ExportGraft[]>;
}

/** Einträge einer Fläche im Zeitraum für den Maßnahmennachweis (nur sichtbare Bäume). */
export async function meadowReportLogs(userId: string, meadowId: string, from: string | null, to: string | null): Promise<ReportLog[]> {
  return db.execute<ReportLog>(sql`
    SELECT l.date, l.type, l.tree_id, t.short_id, t.label, t.species, l.duration_min, l.kg, l.amount, l.unit, l.bonitur, l.author, l.user_name, l.notes,
      (SELECT string_agg(COALESCE(v.name, g.working_name, 'Unbestimmte Sorte'), ', ' ORDER BY g.is_main DESC, g.created_at)
         FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id WHERE g.tree_id = t.id AND g.deleted_at IS NULL) AS varieties
    FROM logs l JOIN trees t ON t.id = l.tree_id AND t.deleted_at IS NULL
    WHERE l.deleted_at IS NULL AND t.meadow_id = ${meadowId} AND ${treeVisibleSql(userId)}
      ${from ? sql`AND l.date >= ${from}` : sql``}
      ${to ? sql`AND l.date <= ${to}` : sql``}
    ORDER BY l.date, lower(t.label)`) as unknown as Promise<ReportLog[]>;
}

export type LogItem = {
  id: string;
  tree_id: string;
  graft_id: string | null;
  type: LogType;
  date: string;
  bonitur: number | null;
  kg: number | null;
  duration_min: number | null;
  notes: string | null;
  author: string | null;
  user_name: string | null;
  amount: number | null;
  unit: string | null;
  created_at: string;
};

export async function listLogs(treeId: string): Promise<LogItem[]> {
  return db.execute<LogItem>(sql`
    SELECT id, tree_id, graft_id, type, date, bonitur, kg, duration_min, notes, author, user_name, amount, unit, created_at
    FROM logs WHERE tree_id = ${treeId} AND deleted_at IS NULL ORDER BY date DESC, created_at DESC`) as unknown as Promise<LogItem[]>;
}

export type PhotoItem = {
  id: string;
  tree_id: string;
  graft_id: string | null;
  log_id: string | null;
  kind: PhotoKind;
  taken_at: string;
  caption: string | null;
  has_file: boolean;
  user_name: string | null;
  created_by: string | null;
};

export async function listPhotos(treeId: string, graftId?: string): Promise<PhotoItem[]> {
  return db.execute<PhotoItem>(sql`
    SELECT id, tree_id, graft_id, log_id, kind, taken_at, caption, (file_key IS NOT NULL) AS has_file, user_name, created_by
    FROM photos WHERE tree_id = ${treeId} AND deleted_at IS NULL ${graftId ? sql`AND graft_id = ${graftId}` : sql``}
    ORDER BY taken_at DESC`) as unknown as Promise<PhotoItem[]>;
}

export type VarietyItem = {
  id: string;
  name: string;
  synonyms: string | null;
  ripening_month: number | null;
  eating_ripeness: string | null;
  taste: string | null;
  usage: string | null;
  species: Species;
  notes: string | null;
  bloom: string | null;
  ploidy: number | null;
  is_custom: number;
  owner_id: string | null;
  owner_name: string | null;
  tree_count: number;
};

/** Mitgelieferte, eigene und – über Freigaben – von sichtbaren Bäumen genutzte Sorten. */
export async function listVarieties(userId: string): Promise<VarietyItem[]> {
  return db.execute<VarietyItem>(sql`
    SELECT v.id, v.name, v.synonyms, v.ripening_month, v.eating_ripeness, v.taste, v.usage, v.species, v.notes, v.bloom, v.ploidy, v.is_custom, v.owner_id, u.display_name AS owner_name,
      (SELECT COUNT(DISTINCT g.tree_id)::int FROM grafts g JOIN trees t ON t.id = g.tree_id
        WHERE g.variety_id = v.id AND g.deleted_at IS NULL AND t.deleted_at IS NULL AND ${treeVisibleSql(userId)}) AS tree_count
    FROM varieties v LEFT JOIN users u ON u.id = v.owner_id
    WHERE v.deleted_at IS NULL AND (v.owner_id IS NULL OR v.owner_id = ${userId} OR v.id IN (
      SELECT g.variety_id FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND ${treeVisibleSql(userId)}))
    ORDER BY lower(v.name)`) as unknown as Promise<VarietyItem[]>;
}

export type YieldRow = { year: number; key: string; label: string; bonitur: number | null; kg: number | null; trees: number };

/** Ertragsverlauf gruppiert nach Sorte, Fläche oder Baum (max. Bonitur, Summe kg je Jahr). */
export async function yieldsBy(userId: string, by: 'variety' | 'meadow' | 'tree', filter: { meadowId?: string; treeId?: string; species?: string } = {}): Promise<YieldRow[]> {
  const key =
    by === 'variety'
      ? sql`COALESCE(v.id::text, 'none')`
      : by === 'meadow'
        ? sql`COALESCE(m.id::text, 'none')`
        : sql`t.id::text`;
  const label =
    by === 'variety'
      ? sql`COALESCE(MAX(v.name), 'Unbestimmte Sorte')`
      : by === 'meadow'
        ? sql`COALESCE(MAX(m.name), 'ohne Fläche')`
        : sql`MAX(COALESCE(t.label, t.short_id)) || COALESCE(' · ' || MAX(m.name), '')`;
  // Ohne Sorte am Eintrag: Hauptsorte des Baums
  return db.execute<YieldRow>(sql`
    SELECT CAST(substr(l.date, 1, 4) AS int) AS year, ${key} AS key, ${label} AS label,
      MAX(l.bonitur) AS bonitur, SUM(l.kg) AS kg, COUNT(DISTINCT t.id)::int AS trees
    FROM logs l
    JOIN trees t ON t.id = l.tree_id AND t.deleted_at IS NULL
    LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    LEFT JOIN grafts g ON g.id = COALESCE(l.graft_id, (SELECT g2.id FROM grafts g2 WHERE g2.tree_id = t.id AND g2.deleted_at IS NULL ORDER BY g2.is_main DESC, g2.created_at LIMIT 1))
    LEFT JOIN varieties v ON v.id = g.variety_id
    WHERE l.type = 'ertrag' AND l.deleted_at IS NULL AND ${treeVisibleSql(userId)}
      ${filter.meadowId ? sql`AND t.meadow_id = ${filter.meadowId}` : sql``}
      ${filter.treeId ? sql`AND t.id = ${filter.treeId}` : sql``}
      ${filter.species ? sql`AND t.species = ${filter.species}` : sql``}
    GROUP BY year, ${key} ORDER BY label, year`) as unknown as Promise<YieldRow[]>;
}

export type WorkLog = { id: string; tree_id: string; tree_label: string | null; short_id: string; meadow_id: string | null; meadow_name: string | null; type: LogType; date: string; duration_min: number | null; author: string | null; user_name: string | null };

/**
 * Einträge für die Arbeitsstunden-Übersicht. Ertragseinträge zählen nur, wenn
 * für sie eine Dauer erfasst ist (sonst wäre jede Ertragsschätzung ein „Einsatz“).
 */
export async function workLogs(userId: string, opts: { meadowId?: string; from?: string; to?: string } = {}): Promise<WorkLog[]> {
  return db.execute<WorkLog>(sql`
    SELECT l.id, l.tree_id, t.label AS tree_label, t.short_id, t.meadow_id, m.name AS meadow_name, l.type, l.date, l.duration_min, l.author, l.user_name
    FROM logs l JOIN trees t ON t.id = l.tree_id AND t.deleted_at IS NULL
    LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    WHERE l.deleted_at IS NULL AND (l.type <> 'ertrag' OR COALESCE(l.duration_min, 0) > 0) AND ${treeVisibleSql(userId)}
      ${opts.meadowId ? sql`AND t.meadow_id = ${opts.meadowId}` : sql``}
      ${opts.from ? sql`AND l.date >= ${opts.from}` : sql``}
      ${opts.to ? sql`AND l.date <= ${opts.to}` : sql``}
    ORDER BY l.date DESC`) as unknown as Promise<WorkLog[]>;
}

export async function getStats(userId: string) {
  const alive = sql.raw(notGoneSql('t.tree_status'));
  // Abgegangene Bäume (abgestorben/gefällt) zählen nicht mit, nur separat als „gone“
  const [r] = await db.execute<{ trees: number; gone: number; meadows: number; unknown: number; suspected: number; varieties: number }>(sql`
    SELECT
      (SELECT COUNT(*)::int FROM trees t WHERE t.deleted_at IS NULL AND ${alive} AND ${treeVisibleSql(userId)}) AS trees,
      (SELECT COUNT(*)::int FROM trees t WHERE t.deleted_at IS NULL AND NOT ${alive} AND ${treeVisibleSql(userId)}) AS gone,
      (SELECT COUNT(*)::int FROM meadows m WHERE m.deleted_at IS NULL AND ${meadowVisibleSql(userId)}) AS meadows,
      (SELECT COUNT(*)::int FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND t.deleted_at IS NULL AND ${alive} AND g.status = 'unbestimmt' AND ${treeVisibleSql(userId)}) AS unknown,
      (SELECT COUNT(*)::int FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND t.deleted_at IS NULL AND ${alive} AND g.status = 'verdacht' AND ${treeVisibleSql(userId)}) AS suspected,
      (SELECT COUNT(DISTINCT g.variety_id)::int FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND t.deleted_at IS NULL AND ${alive} AND g.variety_id IS NOT NULL AND ${treeVisibleSql(userId)}) AS varieties`);
  return r;
}

export async function getUserSettings(userId: string) {
  const [r] = await db.execute<{ tile_source: string; custom_tile_url: string; display_name: string; default_visibility: VisibilityOverride }>(
    sql`SELECT tile_source, custom_tile_url, display_name, default_visibility FROM users WHERE id = ${userId}`,
  );
  return r;
}
