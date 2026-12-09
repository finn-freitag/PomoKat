import { parseDataVersion } from '@pomokat/shared';

import { json, withAuth } from '@/lib/api';
import { pull } from '@/lib/sync/pull';

export const GET = withAuth(async (req, auth) => {
  const q = new URL(req.url).searchParams;
  const cursor = Math.max(0, Number(q.get('cursor') ?? 0) || 0);
  const limit = Math.min(2000, Math.max(1, Number(q.get('limit') ?? 1000) || 1000));
  // Ohne data_version: App ≤ 1.1.0 (Datenstand 1)
  return json(await pull(auth.user.id, cursor, q.get('access_hash'), limit, parseDataVersion(q.get('data_version'))));
});
