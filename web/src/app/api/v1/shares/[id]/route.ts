import { apiError, json, readJson, withAuth } from '@/lib/api';
import { deleteShare, updateShare } from '@/lib/data/shares';

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = withAuth<Ctx>(async (req, auth, ctx) => {
  const { id } = await ctx.params;
  const b = await readJson<{ role?: string }>(req);
  return (await updateShare(auth.user.id, id, b?.role ?? '')) ? json({ ok: true }) : apiError('Freigabe nicht gefunden', 404);
});

export const DELETE = withAuth<Ctx>(async (_req, auth, ctx) => {
  const { id } = await ctx.params;
  return (await deleteShare(auth.user.id, id)) ? json({ ok: true }) : apiError('Freigabe nicht gefunden', 404);
});
