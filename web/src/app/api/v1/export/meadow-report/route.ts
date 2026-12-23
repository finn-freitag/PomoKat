import { exportStamp } from '@pomokat/shared';
import { authFromRequest } from '@/lib/auth/current';
import { meadowReportFor, reportPeriod } from '@/lib/data/export';

/** Maßnahmennachweis einer Fläche als CSV: ?meadow=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(req: Request) {
  const auth = await authFromRequest(req);
  if (!auth) return Response.json({ error: 'Nicht angemeldet' }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const meadowId = params.get('meadow') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(meadowId)) return Response.json({ error: 'Fläche fehlt' }, { status: 400 });
  const { from, to } = reportPeriod(params);
  const r = await meadowReportFor(auth.user.id, meadowId, from, to);
  if (!r) return Response.json({ error: 'Fläche nicht gefunden' }, { status: 404 });
  const slug = r.meadow.name.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'flaeche';
  return new Response(r.csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="massnahmen-${slug}-${exportStamp()}.csv"`, 'Cache-Control': 'no-store' },
  });
}
