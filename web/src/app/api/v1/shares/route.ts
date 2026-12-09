import { sql } from 'drizzle-orm';

import { apiError, json, readJson, withAuth } from '@/lib/api';
import { db } from '@/lib/db';
import { createShare, sharesGiven, sharesReceived } from '@/lib/data/shares';

/** Freigaben verwalten (App): Liste und neue Freigabe. */
export const GET = withAuth(async (_req, auth) => {
  const [given, received, targets] = await Promise.all([
    sharesGiven(auth.user.id),
    sharesReceived(auth.user.id),
    db.execute<{ scope: string; id: string; name: string }>(sql`
      SELECT 'meadow' AS scope, id, name FROM meadows WHERE owner_id = ${auth.user.id} AND deleted_at IS NULL
      UNION ALL
      SELECT 'tree', t.id, 'Baum ' || COALESCE(t.label, t.short_id) || COALESCE(' · ' || m.name, '') FROM trees t LEFT JOIN meadows m ON m.id = t.meadow_id
      WHERE t.owner_id = ${auth.user.id} AND t.deleted_at IS NULL ORDER BY 1, 3`),
  ]);
  return json({ given, received, targets });
});

export const POST = withAuth(async (req, auth) => {
  const b = await readJson<{ scope?: string; scope_id?: string; username?: string; role?: string }>(req);
  if (!b) return apiError('Ungültige Daten', 400);
  const r = await createShare(auth.user.id, b.scope ?? '', b.scope_id ?? '', b.username ?? '', b.role ?? 'read');
  return r.ok ? json({ id: r.id }) : apiError(r.error, 400);
});
