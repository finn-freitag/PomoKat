import 'server-only';

import { sql } from 'drizzle-orm';

import { normalizeProfile, type ProfileSettings, type VisibilityOverride } from '@pomokat/shared';
import { db } from '../db';
import { filterMeadow, filterTree, treeVisibility, type PublicMeadow, type PublicTree, type RawGraft, type RawMeadow, type RawTree } from './publicFilter';

const TREE_COLS = sql`t.id, t.short_id, t.label, t.meadow_id, t.lat, t.lng, t.planting_year, t.stem_form, t.sponsorship, t.visibility, t.self_pick, t.owner_id`;

async function graftsFor(treeIds: string[]): Promise<RawGraft[]> {
  if (!treeIds.length) return [];
  return (await db.execute<RawGraft>(sql`
    SELECT g.tree_id, g.status, g.working_name, g.is_main, v.name AS variety_name, v.taste, v.usage, v.ripening_month, v.eating_ripeness
    FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id
    WHERE g.deleted_at IS NULL AND g.tree_id IN ${sql`(${sql.join(treeIds.map((i) => sql`${i}`), sql`, `)})`}`)) as unknown as RawGraft[];
}

export type OwnerInfo = { id: string; username: string; display_name: string; default_visibility: VisibilityOverride; profile: ProfileSettings };

export async function getOwner(userId: string): Promise<OwnerInfo | null> {
  const [u] = await db.execute<OwnerInfo>(sql`SELECT id, username, display_name, default_visibility, profile FROM users WHERE id = ${userId} AND disabled_at IS NULL`);
  return u ? { ...u, profile: normalizeProfile(u.profile) } : null;
}

/** Öffentliche Baum-Infoseite /b/<short_id>. */
export async function publicTreeByShortId(shortId: string, viewerId: string | null) {
  const [t] = await db.execute<RawTree & { owner_id: string }>(sql`SELECT ${TREE_COLS} FROM trees t WHERE t.short_id = ${shortId} AND t.deleted_at IS NULL`);
  if (!t) return null;
  const owner = await getOwner(t.owner_id);
  if (!owner) return null;
  const [m] = t.meadow_id
    ? await db.execute<RawMeadow>(sql`SELECT id, name, polygon, visibility, self_pick FROM meadows WHERE id = ${t.meadow_id} AND deleted_at IS NULL`)
    : [];
  const access = viewerId ? await hasTreeAccess(viewerId, t) : false;
  const tree = filterTree(t, m ?? null, owner.default_visibility, await graftsFor([t.id]), access);
  const profileVisible = owner.profile.mode === 'public';
  let photos: { id: string; kind: string; caption: string | null; taken_at: string }[] = [];
  if (tree?.photos) {
    photos = await db.execute(sql`SELECT id, kind, caption, taken_at FROM photos WHERE tree_id = ${t.id} AND deleted_at IS NULL AND file_key IS NOT NULL ORDER BY taken_at DESC LIMIT 24`);
  }
  let yields: { year: number; bonitur: number | null; kg: number | null }[] = [];
  if (tree?.yields) {
    yields = await db.execute(sql`SELECT CAST(substr(date,1,4) AS int) AS year, MAX(bonitur) AS bonitur, SUM(kg) AS kg FROM logs WHERE tree_id = ${t.id} AND type = 'ertrag' AND deleted_at IS NULL GROUP BY year ORDER BY year`);
  }
  return { shortId: t.short_id, tree, owner: { username: owner.username, display_name: owner.display_name, profileVisible }, photos, yields, access, treeId: t.id };
}

async function hasTreeAccess(viewerId: string, t: { id: string; owner_id: string; meadow_id: string | null }) {
  if (viewerId === t.owner_id) return true;
  const rows = await db.execute(
    sql`SELECT 1 FROM shares WHERE target_user_id = ${viewerId} AND ((scope = 'tree' AND scope_id = ${t.id}) OR (scope = 'meadow' AND scope_id = ${t.meadow_id}))`,
  );
  return rows.length > 0;
}

/** Ist ein Foto öffentlich sichtbar (Baum öffentlich und Fotos freigegeben)? */
export async function isPhotoPublic(photoId: string): Promise<boolean> {
  const [r] = await db.execute<RawTree & { owner_id: string; default_visibility: VisibilityOverride; m_id: string | null; m_visibility: VisibilityOverride; m_polygon: unknown; m_self_pick: number }>(sql`
    SELECT ${TREE_COLS}, u.default_visibility, m.id AS m_id, m.visibility AS m_visibility, m.self_pick AS m_self_pick
    FROM photos p JOIN trees t ON t.id = p.tree_id JOIN users u ON u.id = t.owner_id
    LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    WHERE p.id = ${photoId} AND p.deleted_at IS NULL AND t.deleted_at IS NULL AND u.disabled_at IS NULL`);
  if (!r) return false;
  const meadow = r.m_id ? ({ id: r.m_id, name: '', polygon: [], visibility: r.m_visibility, self_pick: r.m_self_pick } as RawMeadow) : null;
  const v = treeVisibility(r.default_visibility, meadow, r);
  return v.listed && v.photos;
}

export type ProfileData = {
  trees: PublicTree[];
  meadows: PublicMeadow[];
  harvest: { year: number; key: string; label: string; bonitur: number | null; kg: number | null }[];
};

/**
 * Daten für die Profilseite: öffentliche Inhalte, für Betrachter mit Freigabe
 * zusätzlich die freigegebenen Flächen/Bäume, für den Eigentümer alles.
 */
export async function profileData(owner: OwnerInfo, viewerId: string | null): Promise<ProfileData> {
  const isOwner = viewerId === owner.id;
  const trees = await db.execute<RawTree>(sql`SELECT ${TREE_COLS} FROM trees t WHERE t.owner_id = ${owner.id} AND t.deleted_at IS NULL ORDER BY lower(t.label), t.created_at`);
  const meadows = await db.execute<RawMeadow>(sql`SELECT id, name, polygon, visibility, self_pick FROM meadows WHERE owner_id = ${owner.id} AND deleted_at IS NULL ORDER BY lower(name)`);
  let sharedTrees = new Set<string>();
  let sharedMeadows = new Set<string>();
  if (viewerId && !isOwner) {
    const s = await db.execute<{ scope: string; scope_id: string }>(sql`SELECT scope, scope_id FROM shares WHERE owner_id = ${owner.id} AND target_user_id = ${viewerId}`);
    sharedMeadows = new Set(s.filter((x) => x.scope === 'meadow').map((x) => x.scope_id));
    sharedTrees = new Set(s.filter((x) => x.scope === 'tree').map((x) => x.scope_id));
  }
  const mById = new Map(meadows.map((m) => [m.id, m]));
  const grafts = await graftsFor(trees.map((t) => t.id));
  const outTrees: PublicTree[] = [];
  for (const t of trees) {
    const full = isOwner || sharedTrees.has(t.id) || (t.meadow_id != null && sharedMeadows.has(t.meadow_id));
    const f = filterTree(t, t.meadow_id ? (mById.get(t.meadow_id) ?? null) : null, owner.default_visibility, grafts, full);
    if (f) outTrees.push(f);
  }
  const outMeadows: PublicMeadow[] = [];
  for (const m of meadows) {
    const f = filterMeadow(m, owner.default_visibility, isOwner || sharedMeadows.has(m.id));
    if (f) outMeadows.push(f);
  }
  // Ernte nur von Bäumen, deren Ertragsdaten freigegeben sind
  const yieldTreeIds = outTrees.filter((t) => t.yields).map((t) => t.id);
  let harvest: ProfileData['harvest'] = [];
  if (yieldTreeIds.length) {
    harvest = await db.execute(sql`
      SELECT CAST(substr(l.date,1,4) AS int) AS year, COALESCE(v.id::text, 'none') AS key, COALESCE(MAX(v.name), 'Unbestimmte Sorte') AS label, MAX(l.bonitur) AS bonitur, SUM(l.kg) AS kg
      FROM logs l
      LEFT JOIN grafts g ON g.id = COALESCE(l.graft_id, (SELECT g2.id FROM grafts g2 WHERE g2.tree_id = l.tree_id AND g2.deleted_at IS NULL ORDER BY g2.is_main DESC, g2.created_at LIMIT 1))
      LEFT JOIN varieties v ON v.id = g.variety_id
      WHERE l.type = 'ertrag' AND l.deleted_at IS NULL AND l.tree_id IN (${sql.join(yieldTreeIds.map((i) => sql`${i}`), sql`, `)})
      GROUP BY year, COALESCE(v.id::text, 'none') ORDER BY label, year`);
  }
  return { trees: outTrees, meadows: outMeadows, harvest };
}
