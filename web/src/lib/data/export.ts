import 'server-only';

import { sql } from 'drizzle-orm';

import { buildCSV, buildGeoJSON, buildGPX, buildGraftCSV, buildKML, buildMeadowReportCSV, isValidIsoDate, type ExportMeadow, type ExportTree } from '@pomokat/shared';
import { db } from '../db';
import { treeVisibleSql } from './access';
import { exportGrafts, getMeadow, listMeadows, listTrees, meadowReportLogs } from './queries';

async function exportData(userId: string): Promise<{ trees: ExportTree[]; meadows: ExportMeadow[] }> {
  const [trees, meadows] = await Promise.all([listTrees(userId), listMeadows(userId)]);
  return {
    trees: trees.map((t) => ({ ...t, self_pick: t.pick_allowed })),
    meadows: meadows.map((m) => ({ id: m.id, name: m.name, polygon: m.polygon, tree_count: m.tree_count, notes: m.notes, self_pick: m.self_pick })),
  };
}

export async function geojsonFor(userId: string) {
  const d = await exportData(userId);
  return buildGeoJSON(d.trees, d.meadows);
}

export async function csvFor(userId: string) {
  return buildCSV((await exportData(userId)).trees);
}

export async function kmlFor(userId: string) {
  const d = await exportData(userId);
  return buildKML(d.trees, d.meadows);
}

export async function gpxFor(userId: string) {
  return buildGPX((await exportData(userId)).trees);
}

export async function graftCsvFor(userId: string) {
  return buildGraftCSV(await exportGrafts(userId));
}

/** Zeitraum aus Anfrageparametern (nur gültige ISO-Daten, sonst offen). */
export function reportPeriod(params: URLSearchParams | Record<string, string | undefined>): { from: string | null; to: string | null } {
  const get = (k: string) => (params instanceof URLSearchParams ? params.get(k) : params[k]) ?? '';
  const ok = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && isValidIsoDate(v) ? v : null);
  return { from: ok(get('from')), to: ok(get('to')) };
}

/** Maßnahmennachweis einer sichtbaren Fläche (null, wenn sie nicht sichtbar ist). */
export async function meadowReportFor(userId: string, meadowId: string, from: string | null, to: string | null) {
  const m = await getMeadow(userId, meadowId);
  if (!m) return null;
  const logs = await meadowReportLogs(userId, meadowId, from, to);
  return { meadow: m, logs, csv: buildMeadowReportCSV({ ...m, area_m2: m.area }, logs, from, to) };
}

/** Vollständige Datensicherung (eigene und freigegebene Daten); mit account=true zusätzlich alle Kontodaten (DSGVO-Auskunft). */
export async function backupFor(userId: string, account: boolean) {
  const vis = treeVisibleSql(userId);
  const data: Record<string, unknown[]> = {
    meadows: await db.execute(sql`SELECT * FROM meadows m WHERE m.owner_id = ${userId} OR m.id IN (SELECT scope_id FROM shares WHERE target_user_id = ${userId} AND scope = 'meadow')`),
    trees: await db.execute(sql`SELECT * FROM trees t WHERE ${vis}`),
    varieties: await db.execute(sql`SELECT * FROM varieties WHERE owner_id = ${userId}`),
    grafts: await db.execute(sql`SELECT g.* FROM grafts g JOIN trees t ON t.id = g.tree_id WHERE ${vis}`),
    determinations: await db.execute(sql`SELECT d.* FROM determinations d JOIN trees t ON t.id = d.tree_id WHERE ${vis}`),
    tasks: await db.execute(sql`SELECT k.* FROM tasks k LEFT JOIN trees t ON t.id = k.tree_id
      WHERE (k.tree_id IS NOT NULL AND ${vis}) OR (k.meadow_id IS NOT NULL AND (k.owner_id = ${userId} OR k.meadow_id IN (SELECT scope_id FROM shares WHERE target_user_id = ${userId} AND scope = 'meadow')))`),
    logs: await db.execute(sql`SELECT l.* FROM logs l JOIN trees t ON t.id = l.tree_id WHERE ${vis}`),
    photos: await db.execute(sql`SELECT p.id, p.tree_id, p.graft_id, p.log_id, p.kind, p.taken_at, p.caption, p.created_by, p.user_name, p.created_at, p.updated_at, p.deleted_at FROM photos p JOIN trees t ON t.id = p.tree_id WHERE ${vis}`),
  };
  const out: Record<string, unknown> = { app: 'PomoKat', version: 2, exported_at: new Date().toISOString(), data };
  if (account) {
    out.account = (
      await db.execute(
        sql`SELECT id, email, pending_email, username, display_name, role, email_verified_at, disabled_at, profile, default_visibility, tile_source, custom_tile_url, (avatar_key IS NOT NULL) AS has_avatar, created_at, updated_at FROM users WHERE id = ${userId}`,
      )
    )[0];
    out.sessions = await db.execute(sql`SELECT kind, device_name, user_agent, ip, created_at, last_used_at FROM sessions WHERE user_id = ${userId}`);
    out.shares_given = await db.execute(sql`SELECT s.scope, s.scope_id, s.role, u.username AS target, s.created_at FROM shares s JOIN users u ON u.id = s.target_user_id WHERE s.owner_id = ${userId}`);
    out.shares_received = await db.execute(sql`SELECT s.scope, s.scope_id, s.role, u.username AS owner, s.created_at FROM shares s JOIN users u ON u.id = s.owner_id WHERE s.target_user_id = ${userId}`);
    out.blocked_users = await db.execute(sql`SELECT u.username, b.created_at FROM user_blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ${userId}`);
    out.username_history = await db.execute(sql`SELECT old_username, created_at FROM username_redirects WHERE user_id = ${userId}`);
    out.hinweis = 'Fotodateien und Profilbild sind nicht eingebettet. Fotos lassen sich über /api/v1/photos/<id>/file und das Profilbild (falls vorhanden) über /api/v1/avatars/<account.id> abrufen. IP-Adressen in Sitzungen werden gekürzt (IPv4 /24, IPv6 /48) gespeichert.';
  }
  return out;
}

/** HTTP-Antwort für die Export-Endpunkte (Cookie- oder Token-Anmeldung). */
export type ExportKind = 'geojson' | 'csv' | 'grafts' | 'kml' | 'gpx' | 'backup';

export async function exportResponse(kind: ExportKind, req: Request): Promise<Response> {
  const { authFromRequest } = await import('../auth/current');
  const { exportStamp } = await import('@pomokat/shared');
  const auth = await authFromRequest(req);
  if (!auth) return Response.json({ error: 'Nicht angemeldet' }, { status: 401 });
  const uid = auth.user.id;
  if (kind === 'geojson') {
    return new Response(JSON.stringify(await geojsonFor(uid), null, 2), {
      headers: { 'Content-Type': 'application/geo+json; charset=utf-8', 'Content-Disposition': `attachment; filename="pomokat-${exportStamp()}.geojson"`, 'Cache-Control': 'no-store' },
    });
  }
  if (kind === 'csv') {
    return new Response(await csvFor(uid), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="pomokat-baeume-${exportStamp()}.csv"`, 'Cache-Control': 'no-store' },
    });
  }
  if (kind === 'grafts') {
    return new Response(await graftCsvFor(uid), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="pomokat-sorten-${exportStamp()}.csv"`, 'Cache-Control': 'no-store' },
    });
  }
  if (kind === 'kml') {
    return new Response(await kmlFor(uid), {
      headers: { 'Content-Type': 'application/vnd.google-earth.kml+xml; charset=utf-8', 'Content-Disposition': `attachment; filename="pomokat-${exportStamp()}.kml"`, 'Cache-Control': 'no-store' },
    });
  }
  if (kind === 'gpx') {
    return new Response(await gpxFor(uid), {
      headers: { 'Content-Type': 'application/gpx+xml; charset=utf-8', 'Content-Disposition': `attachment; filename="pomokat-${exportStamp()}.gpx"`, 'Cache-Control': 'no-store' },
    });
  }
  const account = new URL(req.url).searchParams.get('account') === '1';
  return new Response(JSON.stringify(await backupFor(uid, account), null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="pomokat-${account ? 'datenauskunft' : 'sicherung'}-${exportStamp()}.json"`, 'Cache-Control': 'no-store' },
  });
}
