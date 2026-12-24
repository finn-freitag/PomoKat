import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { isUuid, notGoneSql, speciesLabel } from '@pomokat/shared';
import { authFromRequest } from '@/lib/auth/current';
import { db } from '@/lib/db';
import { meadowVisibleSql, treeVisibleSql } from '@/lib/data/access';
import { ensureMeadowShortId } from '@/lib/data/mutate';
import { env } from '@/lib/env';
import { parsePlaqueFields, plaquesPdf, plaquesSvg, type Plaque } from '@/lib/plaques';
import { FILE_RESPONSE_CSP } from '@/lib/storage';

const idList = (s: string | null) => (s ?? '').split(',').filter(isUuid).slice(0, 1000);
const inList = (ids: string[]) => sql.join(ids.map((i) => sql`${i}`), sql`, `);

/**
 * QR-Plaketten als PDF oder SVG.
 * Bäume: ids=<uuid,…> oder meadow=<uuid> (alle Bäume der Fläche) oder all=1.
 * Wiesen: meadows=<uuid,…> (Plakette für die öffentliche Wiesenseite).
 * Weitere Parameter: format=pdf|svg; layout=single|sheet;
 * show=<Feld,…> (qr, title, hint, species, headline, label, meadow, ripening, planted, sponsor, stats, note, shortId, url);
 * title=<eigener Titel>; note=<eigener Text>; label=0 (alt: ohne Nummer/Fläche, wenn show fehlt)
 */
export async function GET(req: Request) {
  const auth = await authFromRequest(req);
  if (!auth) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const ids = idList(q.get('ids'));
  const meadowIds = idList(q.get('meadows'));
  const meadow = q.get('meadow');
  const format = q.get('format') === 'svg' ? 'svg' : 'pdf';
  const layout = q.get('layout') === 'single' ? 'single' : 'sheet';
  const filter = ids.length
    ? sql`AND t.id IN (${inList(ids)})`
    : meadow && isUuid(meadow)
      ? sql`AND t.meadow_id = ${meadow}`
      : q.get('all') === '1'
        ? sql``
        : null;
  if (!filter && !meadowIds.length) return NextResponse.json({ error: 'Bitte Bäume oder Flächen auswählen (ids, meadows, meadow oder all=1).' }, { status: 400 });

  const items: Plaque[] = [];
  if (meadowIds.length) {
    const rows = await db.execute<{ id: string; name: string; short_id: string | null; tree_count: number; variety_count: number }>(sql`
      SELECT m.id, m.name, m.short_id,
        (SELECT COUNT(*)::int FROM trees t WHERE t.meadow_id = m.id AND t.deleted_at IS NULL AND ${sql.raw(notGoneSql('t.tree_status'))}) AS tree_count,
        (SELECT COUNT(DISTINCT g.variety_id)::int FROM grafts g JOIN trees t ON t.id = g.tree_id
           WHERE t.meadow_id = m.id AND t.deleted_at IS NULL AND g.deleted_at IS NULL AND g.variety_id IS NOT NULL AND g.status <> 'unbestimmt' AND ${sql.raw(notGoneSql('t.tree_status'))}) AS variety_count
      FROM meadows m
      WHERE m.deleted_at IS NULL AND ${meadowVisibleSql(auth.user.id)} AND m.id IN (${inList(meadowIds)}) ORDER BY lower(m.name)`);
    for (const r of rows) {
      const sid = r.short_id ?? (await ensureMeadowShortId(r.id));
      if (sid) items.push({ kind: 'meadow', shortId: sid, headline: r.name, label: null, meadow: null, treeCount: r.tree_count, varietyCount: r.variety_count });
    }
  }
  if (filter) {
    // Große Zeile: nur bestimmte bzw. vermutete Sorten – Unbestimmtes gehört nicht auf ein dauerhaftes Schild
    const rows = await db.execute<{
      short_id: string;
      label: string | null;
      meadow: string | null;
      varieties: string | null;
      species: string | null;
      planting_year: number | null;
      planting_year_estimated: number;
      sponsorship: string | null;
      ripening_month: number | null;
    }>(sql`
      SELECT t.short_id, t.label, m.name AS meadow, t.species, t.planting_year, t.planting_year_estimated, t.sponsorship,
        (SELECT v.ripening_month FROM grafts g JOIN varieties v ON v.id = g.variety_id
           WHERE g.tree_id = t.id AND g.deleted_at IS NULL AND g.status <> 'unbestimmt' ORDER BY g.is_main DESC, g.created_at LIMIT 1) AS ripening_month,
        (SELECT string_agg(n, ' / ') FROM (
           SELECT v.name AS n FROM grafts g JOIN varieties v ON v.id = g.variety_id
           WHERE g.tree_id = t.id AND g.deleted_at IS NULL AND g.status <> 'unbestimmt' ORDER BY g.is_main DESC, g.created_at LIMIT 2) x) AS varieties
      FROM trees t LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
      WHERE t.deleted_at IS NULL AND ${treeVisibleSql(auth.user.id)} ${filter}
      ORDER BY lower(m.name) NULLS LAST, length(t.label), t.label, t.created_at`);
    for (const r of rows)
      items.push({
        kind: 'tree',
        shortId: r.short_id,
        headline: r.varieties,
        label: r.label,
        meadow: r.meadow,
        species: speciesLabel(r.species),
        plantingYear: r.planting_year,
        plantingEstimated: !!r.planting_year_estimated,
        sponsor: r.sponsorship,
        ripeningMonth: r.ripening_month,
      });
  }
  const opts = {
    baseUrl: env.baseUrl,
    title: q.get('title')?.trim().slice(0, 80) || env.instanceName,
    layout,
    fields: parsePlaqueFields(q.get('show'), q.get('label')),
    note: q.get('note')?.trim().slice(0, 200) || null,
  } as const;
  const name = `pomokat-plaketten-${items.length === 1 ? items[0].shortId : items.length}`;
  if (format === 'svg') {
    const inline = q.get('inline') === '1';
    return new NextResponse(plaquesSvg(items, opts), {
      headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Content-Disposition': inline ? 'inline' : `attachment; filename="${name}.svg"`, 'Cache-Control': 'no-store', 'Content-Security-Policy': FILE_RESPONSE_CSP },
    });
  }
  const pdf = await plaquesPdf(items, opts);
  return new NextResponse(Buffer.from(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}.pdf"`, 'Cache-Control': 'no-store' } });
}
