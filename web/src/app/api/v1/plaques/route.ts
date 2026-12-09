import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { isUuid } from '@pomokat/shared';
import { authFromRequest } from '@/lib/auth/current';
import { db } from '@/lib/db';
import { treeVisibleSql } from '@/lib/data/access';
import { env } from '@/lib/env';
import { plaquesPdf, plaquesSvg } from '@/lib/plaques';

/**
 * QR-Plaketten als PDF oder SVG.
 * Parameter: ids=<uuid,…> oder meadow=<uuid> oder all=1; format=pdf|svg; layout=single|sheet; label=1
 */
export async function GET(req: Request) {
  const auth = await authFromRequest(req);
  if (!auth) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const ids = (q.get('ids') ?? '').split(',').filter(isUuid).slice(0, 1000);
  const meadow = q.get('meadow');
  const format = q.get('format') === 'svg' ? 'svg' : 'pdf';
  const layout = q.get('layout') === 'single' ? 'single' : 'sheet';
  const filter = ids.length
    ? sql`AND t.id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`
    : meadow && isUuid(meadow)
      ? sql`AND t.meadow_id = ${meadow}`
      : q.get('all') === '1'
        ? sql``
        : null;
  if (!filter) return NextResponse.json({ error: 'Bitte Bäume auswählen (ids, meadow oder all=1).' }, { status: 400 });
  const rows = await db.execute<{ short_id: string; label: string | null; meadow: string | null }>(sql`
    SELECT t.short_id, t.label, m.name AS meadow FROM trees t LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    WHERE t.deleted_at IS NULL AND ${treeVisibleSql(auth.user.id)} ${filter}
    ORDER BY lower(m.name) NULLS LAST, length(t.label), t.label, t.created_at`);
  const items = rows.map((r) => ({ shortId: r.short_id, label: r.label, meadow: r.meadow }));
  const opts = { baseUrl: env.baseUrl, title: env.instanceName, layout, showLabel: q.get('label') !== '0' } as const;
  const name = `pomokat-plaketten-${items.length === 1 ? items[0].shortId : items.length}`;
  if (format === 'svg') {
    return new NextResponse(plaquesSvg(items, opts), { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.svg"` } });
  }
  const pdf = await plaquesPdf(items, opts);
  return new NextResponse(Buffer.from(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}.pdf"` } });
}
