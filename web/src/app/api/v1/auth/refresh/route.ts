import { apiError, json, readJson } from '@/lib/api';
import { LIMITS, rateLimit } from '@/lib/auth/rateLimit';
import { clientIp } from '@/lib/auth/request';
import { refreshAppSession } from '@/lib/auth/sessions';

/** Refresh-Token gegen neue Tokens tauschen (Rotation). */
export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  if (!rateLimit(`refresh:${ip}`, LIMITS.refreshPerIp.limit, LIMITS.refreshPerIp.windowMs).ok) return apiError('Zu viele Anfragen', 429);
  const body = await readJson<{ refresh_token?: string }>(req);
  const r = await refreshAppSession(body?.refresh_token ?? '', ip);
  if (!r) return apiError('Sitzung abgelaufen oder widerrufen – bitte neu anmelden', 401);
  return json({ access_token: r.access_token, refresh_token: r.refresh_token, expires_in: r.expires_in });
}
