import 'server-only';

import { sql } from 'drizzle-orm';

import {
  CUT_TYPES,
  polygonArea,
  resolveSelfPick,
  STATUS_ORDER,
  type AccessRole,
  type DeterminationStatus,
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
};

export async function listMeadows(userId: string): Promise<MeadowItem[]> {
  const rows = await db.execute<Omit<MeadowItem, 'area'>>(sql`
    SELECT m.id, m.name, m.notes, m.owner_info, m.polygon, m.color, m.visibility, m.self_pick, m.owner_id, m.created_at, m.short_id, m.public_info,
      u.display_name AS owner_name, u.username AS owner_username, ${meadowRoleSql(userId)} AS role,
      (SELECT COUNT(*)::int FROM trees t WHERE t.meadow_id = m.id AND t.deleted_at IS NULL) AS tree_count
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
  rootstock: string | null;
  notes: string | null;
  sponsorship: string | null;
  visibility: VisibilityOverride;
  self_pick: number | null;
  owner_id: string;
  owner_name: string;
  owner_username: string;
  role: AccessRole;
  varieties: string | null;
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
      t.rootstock, t.notes, t.sponsorship, t.visibility, t.self_pick, t.owner_id, t.created_at, t.updated_at,
      m.name AS meadow_name, m.self_pick AS meadow_self_pick,
      u.display_name AS owner_name, u.username AS owner_username, ${treeRoleSql(userId)} AS role,
      (SELECT string_agg(n, ', ') FROM (
         SELECT COALESCE(v.name, g.working_name, 'Unbestimmte Sorte') AS n FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id
         WHERE g.tree_id = t.id AND g.deleted_at IS NULL ORDER BY g.is_main DESC, g.created_at) x) AS varieties,
      (SELECT MIN(CASE g.status WHEN 'unbestimmt' THEN 0 WHEN 'verdacht' THEN 1 ELSE 2 END) FROM grafts g WHERE g.tree_id = t.id AND g.deleted_at IS NULL) AS worst_rank,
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
    worst_status: worst_rank == null ? null : STATUS_ORDER[worst_rank],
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
    SELECT g.*, v.name AS variety_name, v.ripening_month, v.eating_ripeness, v.taste, v.usage
    FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id
    WHERE g.tree_id = ${treeId} AND g.deleted_at IS NULL ORDER BY g.is_main DESC, g.created_at`) as unknown as Promise<GraftItem[]>;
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
  created_at: string;
};

export async function listLogs(treeId: string): Promise<LogItem[]> {
  return db.execute<LogItem>(sql`
    SELECT id, tree_id, graft_id, type, date, bonitur, kg, duration_min, notes, author, user_name, created_at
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
};

export async function listPhotos(treeId: string, graftId?: string): Promise<PhotoItem[]> {
  return db.execute<PhotoItem>(sql`
    SELECT id, tree_id, graft_id, log_id, kind, taken_at, caption, (file_key IS NOT NULL) AS has_file, user_name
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
  is_custom: number;
  owner_id: string | null;
  owner_name: string | null;
  tree_count: number;
};

/** Mitgelieferte, eigene und – über Freigaben – von sichtbaren Bäumen genutzte Sorten. */
export async function listVarieties(userId: string): Promise<VarietyItem[]> {
  return db.execute<VarietyItem>(sql`
    SELECT v.id, v.name, v.synonyms, v.ripening_month, v.eating_ripeness, v.taste, v.usage, v.is_custom, v.owner_id, u.display_name AS owner_name,
      (SELECT COUNT(DISTINCT g.tree_id)::int FROM grafts g JOIN trees t ON t.id = g.tree_id
        WHERE g.variety_id = v.id AND g.deleted_at IS NULL AND t.deleted_at IS NULL AND ${treeVisibleSql(userId)}) AS tree_count
    FROM varieties v LEFT JOIN users u ON u.id = v.owner_id
    WHERE v.deleted_at IS NULL AND (v.owner_id IS NULL OR v.owner_id = ${userId} OR v.id IN (
      SELECT g.variety_id FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND ${treeVisibleSql(userId)}))
    ORDER BY lower(v.name)`) as unknown as Promise<VarietyItem[]>;
}

export type YieldRow = { year: number; key: string; label: string; bonitur: number | null; kg: number | null; trees: number };

/** Ertragsverlauf gruppiert nach Sorte, Fläche oder Baum (max. Bonitur, Summe kg je Jahr). */
export async function yieldsBy(userId: string, by: 'variety' | 'meadow' | 'tree', filter: { meadowId?: string; treeId?: string } = {}): Promise<YieldRow[]> {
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
    GROUP BY year, ${key} ORDER BY label, year`) as unknown as Promise<YieldRow[]>;
}

export type WorkLog = { id: string; tree_id: string; tree_label: string | null; short_id: string; meadow_id: string | null; meadow_name: string | null; type: LogType; date: string; duration_min: number | null; author: string | null; user_name: string | null };

/** Einträge für die Arbeitsstunden-Übersicht (nur mit Dauer oder Beteiligten). */
export async function workLogs(userId: string, opts: { meadowId?: string; from?: string; to?: string } = {}): Promise<WorkLog[]> {
  return db.execute<WorkLog>(sql`
    SELECT l.id, l.tree_id, t.label AS tree_label, t.short_id, t.meadow_id, m.name AS meadow_name, l.type, l.date, l.duration_min, l.author, l.user_name
    FROM logs l JOIN trees t ON t.id = l.tree_id AND t.deleted_at IS NULL
    LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    WHERE l.deleted_at IS NULL AND l.type <> 'ertrag' AND ${treeVisibleSql(userId)}
      ${opts.meadowId ? sql`AND t.meadow_id = ${opts.meadowId}` : sql``}
      ${opts.from ? sql`AND l.date >= ${opts.from}` : sql``}
      ${opts.to ? sql`AND l.date <= ${opts.to}` : sql``}
    ORDER BY l.date DESC`) as unknown as Promise<WorkLog[]>;
}

export async function getStats(userId: string) {
  const [r] = await db.execute<{ trees: number; meadows: number; unknown: number; suspected: number; varieties: number }>(sql`
    SELECT
      (SELECT COUNT(*)::int FROM trees t WHERE t.deleted_at IS NULL AND ${treeVisibleSql(userId)}) AS trees,
      (SELECT COUNT(*)::int FROM meadows m WHERE m.deleted_at IS NULL AND ${meadowVisibleSql(userId)}) AS meadows,
      (SELECT COUNT(*)::int FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND t.deleted_at IS NULL AND g.status = 'unbestimmt' AND ${treeVisibleSql(userId)}) AS unknown,
      (SELECT COUNT(*)::int FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND t.deleted_at IS NULL AND g.status = 'verdacht' AND ${treeVisibleSql(userId)}) AS suspected,
      (SELECT COUNT(DISTINCT g.variety_id)::int FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE g.deleted_at IS NULL AND t.deleted_at IS NULL AND g.variety_id IS NOT NULL AND ${treeVisibleSql(userId)}) AS varieties`);
  return r;
}

export async function getUserSettings(userId: string) {
  const [r] = await db.execute<{ tile_source: string; custom_tile_url: string; display_name: string; default_visibility: VisibilityOverride }>(
    sql`SELECT tile_source, custom_tile_url, display_name, default_visibility FROM users WHERE id = ${userId}`,
  );
  return r;
}
