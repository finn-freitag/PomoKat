import { aggregateWork, isUuid } from '@pomokat/shared';
import { json, withAuth } from '@/lib/api';
import { workLogs } from '@/lib/data/queries';

/** Arbeitsstunden pro Person und Fläche (Team-Übersicht inkl. freigegebener Flächen). */
export const GET = withAuth(async (req, auth) => {
  const q = new URL(req.url).searchParams;
  const year = /^\d{4}$/.test(q.get('year') ?? '') ? q.get('year')! : String(new Date().getFullYear());
  const meadow = q.get('meadow');
  const logs = await workLogs(auth.user.id, { meadowId: meadow && isUuid(meadow) ? meadow : undefined, from: `${year}-01-01`, to: `${year}-12-31` });
  return json({ year, rows: aggregateWork(logs), total_minutes: logs.reduce((s, l) => s + (l.duration_min ?? 0), 0) });
});
