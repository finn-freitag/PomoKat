import { json, withAuth } from '@/lib/api';
import { revokeSession } from '@/lib/auth/sessions';

/** Abmelden in der App: Sitzung (Gerät) widerrufen. */
export const POST = withAuth(async (_req, auth) => {
  await revokeSession(auth.user.id, auth.sessionId);
  return json({ ok: true });
});
