import 'server-only';

import { sql } from 'drizzle-orm';

import { normalizeProfile, type ProfileSettings, type VisibilityOverride } from '@pomokat/shared';
import { db } from '../db';
import { filterMeadow, filterTree, meadowVisibility, treeVisibility, type PublicMeadow, type PublicTree, type RawGraft, type RawMeadow, type RawTree } from './publicFilter';

const TREE_COLS = sql`t.id, t.short_id, t.label, t.meadow_id, t.lat, t.lng, t.planting_year, t.stem_form, t.sponsorship, t.visibility, t.self_pick, t.owner_id,
  t.species, t.tree_status, t.status_date, t.planting_year_estimated, t.trunk_circumference_cm, t.tree_height_m, t.crown_diameter_m,
  (SELECT p.id FROM photos p WHERE p.id = t.cover_photo_id AND p.tree_id = t.id AND p.deleted_at IS NULL AND p.file_key IS NOT NULL) AS cover_photo_id`;
const MEADOW_COLS = sql`m.id, m.name, m.polygon, m.visibility, m.self_pick, m.short_id, m.public_info, m.owner_id`;

async function graftsFor(treeIds: string[]): Promise<RawGraft[]> {
  if (!treeIds.length) return [];
  return (await db.execute<RawGraft>(sql`
    SELECT g.tree_id, g.status, g.working_name, g.is_main, v.name AS variety_name, v.taste, v.usage, v.ripening_month, v.eating_ripeness
    FROM grafts g LEFT JOIN varieties v ON v.id = g.variety_id
    WHERE g.deleted_at IS NULL AND g.tree_id IN ${sql`(${sql.join(treeIds.map((i) => sql`${i}`), sql`, `)})`}`)) as unknown as RawGraft[];
}

export type OwnerInfo = { id: string; username: string; display_name: string; avatar_key: string | null; default_visibility: VisibilityOverride; profile: ProfileSettings };

export async function getOwner(userId: string): Promise<OwnerInfo | null> {
  const [u] = await db.execute<OwnerInfo>(sql`SELECT id, username, display_name, avatar_key, default_visibility, profile FROM users WHERE id = ${userId} AND disabled_at IS NULL`);
  return u ? { ...u, profile: normalizeProfile(u.profile) } : null;
}

/** Öffentliche Baum-Infoseite /b/<short_id>. */
export async function publicTreeByShortId(shortId: string, viewerId: string | null) {
  const [t] = await db.execute<RawTree & { owner_id: string }>(sql`SELECT ${TREE_COLS} FROM trees t WHERE t.short_id = ${shortId} AND t.deleted_at IS NULL`);
  if (!t) return null;
  const owner = await getOwner(t.owner_id);
  if (!owner) return null;
  const [m] = t.meadow_id
    ? await db.execute<RawMeadow>(sql`SELECT ${MEADOW_COLS} FROM meadows m WHERE m.id = ${t.meadow_id} AND m.deleted_at IS NULL`)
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
  const meadowPublic = !!(m && (access || meadowVisibility(owner.default_visibility, m).listed));
  return {
    shortId: t.short_id,
    tree,
    owner: { id: owner.id, username: owner.username, display_name: owner.display_name, avatar_key: owner.avatar_key, profileVisible },
    photos,
    yields,
    access,
    treeId: t.id,
    meadowShortId: meadowPublic ? (m!.short_id ?? null) : null,
  };
}

/** Öffentliche Wiesenseite /w/<short_id>: Fläche mit allen öffentlichen Bäumen. */
export async function publicMeadowByShortId(shortId: string, viewerId: string | null) {
  const [m] = await db.execute<RawMeadow & { owner_id: string }>(sql`SELECT ${MEADOW_COLS} FROM meadows m WHERE m.short_id = ${shortId} AND m.deleted_at IS NULL`);
  if (!m) return null;
  const owner = await getOwner(m.owner_id);
  if (!owner) return null;
  const access =
    !!viewerId &&
    (viewerId === m.owner_id || (await db.execute(sql`SELECT 1 FROM shares WHERE target_user_id = ${viewerId} AND scope = 'meadow' AND scope_id = ${m.id}`)).length > 0);
  const meadow = filterMeadow(m, owner.default_visibility, access);
  const profileVisible = owner.profile.mode === 'public';
  const ownerOut = { id: owner.id, username: owner.username, display_name: owner.display_name, avatar_key: owner.avatar_key, profileVisible };
  if (!meadow) return { meadow: null, trees: [] as PublicTree[], yields: [], owner: ownerOut, access, meadowId: m.id };
  const raw = await db.execute<RawTree>(sql`SELECT ${TREE_COLS} FROM trees t WHERE t.meadow_id = ${m.id} AND t.deleted_at IS NULL ORDER BY length(t.label) NULLS LAST, t.label, t.created_at`);
  const grafts = await graftsFor(raw.map((t) => t.id));
  // Abgegangene Bäume stehen nicht mehr auf der Fläche
  const trees = raw.map((t) => filterTree(t, m, owner.default_visibility, grafts, access)).filter((t): t is PublicTree => t != null && !t.gone);
  const yieldIds = trees.filter((t) => t.yields).map((t) => t.id);
  let yields: { year: number; bonitur: number | null; kg: number | null }[] = [];
  if (yieldIds.length) {
    yields = await db.execute(sql`
      SELECT CAST(substr(date,1,4) AS int) AS year, MAX(bonitur) AS bonitur, SUM(kg) AS kg FROM logs
      WHERE type = 'ertrag' AND deleted_at IS NULL AND tree_id IN (${sql.join(yieldIds.map((i) => sql`${i}`), sql`, `)})
      GROUP BY year ORDER BY year`);
  }
  return { meadow, trees, yields, owner: ownerOut, access, meadowId: m.id };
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
  // Das Profilbild eines öffentlichen Baums ist immer sichtbar, die übrigen Fotos nur mit Freigabe
  return v.listed && (v.photos || r.cover_photo_id === photoId);
}

/** Ort auf der Selbstpflück-Karte: eine öffentliche Fläche mit ihren Pflückbäumen oder ein einzelner Baum. */
export type SelfPickPlace = { key: string; name: string | null; shortId: string | null; trees: PublicTree[] };

/**
 * Alle Bäume der Instanz, an denen öffentlich gepflückt werden darf (/selbstpfluecken).
 * Es gelten dieselben Freigaben wie auf den Infoseiten – unabhängig vom Betrachter, damit
 * niemand eigene private Bäume auf der öffentlichen Karte vermutet. Bäume mit verborgener
 * Position fehlen ganz, ebenso abgegangene Bäume und gesperrte Konten.
 */
export async function selfPickPlaces(): Promise<SelfPickPlace[]> {
  const candidates = await db.execute<RawTree & { default_visibility: VisibilityOverride }>(sql`
    SELECT ${TREE_COLS}, u.default_visibility
    FROM trees t JOIN users u ON u.id = t.owner_id
    LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    WHERE t.deleted_at IS NULL AND u.disabled_at IS NULL AND t.lat IS NOT NULL AND t.lng IS NOT NULL
      AND COALESCE(t.self_pick, m.self_pick, 0) = 1
    ORDER BY lower(m.name) NULLS LAST, length(t.label) NULLS LAST, t.label, t.created_at`);
  const meadowIds = [...new Set(candidates.flatMap((t) => (t.meadow_id ? [t.meadow_id] : [])))];
  const meadows = meadowIds.length
    ? await db.execute<RawMeadow>(sql`SELECT ${MEADOW_COLS} FROM meadows m WHERE m.deleted_at IS NULL AND m.id IN (${sql.join(meadowIds.map((i) => sql`${i}`), sql`, `)})`)
    : [];
  const mById = new Map(meadows.map((m) => [m.id, m]));
  const meadowOf = (t: RawTree) => (t.meadow_id ? (mById.get(t.meadow_id) ?? null) : null);

  const listed = candidates.filter((t) => treeVisibility(t.default_visibility, meadowOf(t), t).listed);
  const graftsByTree = new Map<string, RawGraft[]>();
  for (const g of await graftsFor(listed.map((t) => t.id))) graftsByTree.set(g.tree_id, [...(graftsByTree.get(g.tree_id) ?? []), g]);

  const places = new Map<string, SelfPickPlace>();
  for (const raw of listed) {
    const meadow = meadowOf(raw);
    const t = filterTree(raw, meadow, raw.default_visibility, graftsByTree.get(raw.id) ?? []);
    if (!t || !t.self_pick || !t.position || t.gone) continue;
    // Nur öffentliche Flächen fassen Bäume zusammen (meadow_name fehlt bei privaten)
    const publicMeadow = meadow && t.meadow_name != null ? meadow : null;
    const key = publicMeadow?.id ?? t.id;
    const place = places.get(key) ?? { key, name: publicMeadow?.name ?? null, shortId: publicMeadow?.short_id ?? null, trees: [] };
    place.trees.push(t);
    places.set(key, place);
  }
  return [...places.values()];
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
  const meadows = await db.execute<RawMeadow>(sql`SELECT ${MEADOW_COLS} FROM meadows m WHERE m.owner_id = ${owner.id} AND m.deleted_at IS NULL ORDER BY lower(m.name)`);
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
    if (f && !f.gone) outTrees.push(f);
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
