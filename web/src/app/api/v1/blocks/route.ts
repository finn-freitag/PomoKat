import { apiError, json, readJson, withAuth } from '@/lib/api';
import { blockUser, listBlocks } from '@/lib/data/blocks';

/** Blockierte Personen: Liste und Blockieren (`user` = ID oder Benutzername). */
export const GET = withAuth(async (_req, auth) => json({ blocks: await listBlocks(auth.user.id) }));

export const POST = withAuth(async (req, auth) => {
  const b = await readJson<{ user?: unknown }>(req);
  const r = await blockUser(auth.user.id, b?.user);
  return r.ok ? json(r) : apiError(r.error, r.status);
});
