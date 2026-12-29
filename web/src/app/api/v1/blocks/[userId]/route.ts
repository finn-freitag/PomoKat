import { apiError, json, withAuth } from '@/lib/api';
import { unblockUser } from '@/lib/data/blocks';

type Ctx = { params: Promise<{ userId: string }> };

/** Blockierung aufheben (stellt frühere Freigaben nicht wieder her). */
export const DELETE = withAuth<Ctx>(async (_req, auth, ctx) => {
  const { userId } = await ctx.params;
  return (await unblockUser(auth.user.id, userId)) ? json({ ok: true }) : apiError('Diese Person ist nicht blockiert.', 404);
});
