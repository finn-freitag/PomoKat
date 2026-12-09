import { apiError, json, readJson, withAuth } from '@/lib/api';
import { push, PushError } from '@/lib/sync/push';

export const POST = withAuth(async (req, auth) => {
  const body = await readJson(req);
  try {
    return json(await push(auth.user.id, body));
  } catch (e) {
    if (e instanceof PushError) return apiError(e.message, 400);
    throw e;
  }
});
