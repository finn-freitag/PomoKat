import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { isUuid } from '@pomokat/shared';
import { authFromRequest } from '@/lib/auth/current';
import { db } from '@/lib/db';
import { meadowVisibleSql, treeVisibleSql } from '@/lib/data/access';
import { ensureMeadowShortId } from '@/lib/data/mutate';
import { env } from '@/lib/env';
import { plaquesPdf, plaquesSvg, type Plaque } from '@/lib/plaques';
import { FILE_RESPONSE_CSP } from '@/lib/storage';

const idList = (s: string | null) => (s ?? '').split(',').filter(isUuid).slice(0, 1000);
const inList = (ids: string[]) => sql.join(ids.map((i) => sql`${i}`), sql`, `);

/**
 * QR-Plaketten als PDF oder SVG.
 * Bäume: ids=<uuid,…> oder meadow=<uuid> (alle Bäume der Fläche) oder all=1.
 * Wiesen: meadows=<uuid,…> (Plakette für die öffentliche Wiesenseite).
 * Weitere Parameter: format=pdf|svg; layout=single|sheet; label=0|1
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
    const rows = await db.execute<{ id: string; name: string; short_id: string | null }>(sql`
      SELECT m.id, m.name, m.short_id FROM meadows m
      WHERE m.deleted_at IS NULL AND ${meadowVisibleSql(auth.user.id)} AND m.id IN (${inList(meadowIds)}) ORDER BY lower(m.name)`);
    for (const r of rows) {
      const sid = r.short_id ?? (await ensureMeadowShortId(r.id));
      if (sid) items.push({ kind: 'meadow', shortId: sid, headline: r.name, label: null, meadow: null });
    }
  }
  if (filter) {
    // Große Zeile: nur bestimmte bzw. vermutete Sorten – Unbestimmtes gehört nicht auf ein dauerhaftes Schild
    const rows = await db.execute<{ short_id: string; label: string | null; meadow: string | null; varieties: string | null }>(sql`
      SELECT t.short_id, t.label, m.name AS meadow,
        (SELECT string_agg(n, ' / ') FROM (
           SELECT v.name AS n FROM grafts g JOIN varieties v ON v.id = g.variety_id
           WHERE g.tree_id = t.id AND g.deleted_at IS NULL AND g.status <> 'unbestimmt' ORDER BY g.is_main DESC, g.created_at LIMIT 2) x) AS varieties
      FROM trees t LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
      WHERE t.deleted_at IS NULL AND ${treeVisibleSql(auth.user.id)} ${filter}
      ORDER BY lower(m.name) NULLS LAST, length(t.label), t.label, t.created_at`);
    for (const r of rows) items.push({ kind: 'tree', shortId: r.short_id, headline: r.varieties, label: r.label, meadow: r.meadow });
  }
  const opts = { baseUrl: env.baseUrl, title: env.instanceName, layout, showLabel: q.get('label') !== '0' } as const;
  const name = `pomokat-plaketten-${items.length === 1 ? items[0].shortId : items.length}`;
  if (format === 'svg') {
    const inline = q.get('inline') === '1';
    return new NextResponse(plaquesSvg(items, opts), {
      headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Content-Disposition': inline ? 'inline' : `attachment; filename="${name}.svg"`, 'Cache-Control': 'no-store', 'Content-Security-Policy': FILE_RESPONSE_CSP },
    });
  }
  const pdf = await plaquesPdf(items, opts);
  return new NextResponse(Buffer.from(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}.pdf"` } });
}
