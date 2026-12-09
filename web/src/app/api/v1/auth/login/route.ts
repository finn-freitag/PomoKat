import type { LoginRequest, TokenResponse } from '@pomokat/shared';
import { checkLogin } from '@/lib/accounts';
import { apiError, json, readJson } from '@/lib/api';
import { LIMITS, rateLimit } from '@/lib/auth/rateLimit';
import { clientIp } from '@/lib/auth/request';
import { createAppSession } from '@/lib/auth/sessions';

/** App-Login: liefert Access- und Refresh-Token. Konten werden nur auf der Website erstellt. */
export async function POST(req: Request) {
  const body = await readJson<LoginRequest>(req);
  if (!body || typeof body.identifier !== 'string' || typeof body.password !== 'string') return apiError('identifier und password erforderlich', 400);
  const ip = clientIp(req.headers);
  const id = body.identifier.trim().toLowerCase();
  const a = rateLimit(`login:ip:${ip}`, LIMITS.loginPerIp.limit, LIMITS.loginPerIp.windowMs);
  const b = rateLimit(`login:id:${id}`, LIMITS.loginPerAccount.limit, LIMITS.loginPerAccount.windowMs);
  if (!a.ok || !b.ok) return apiError('Zu viele Anmeldeversuche. Bitte später erneut versuchen.', 429);
  const r = await checkLogin(id, body.password);
  if (!r.ok) return apiError(r.error, 401);
  const u = r.value;
  const t = await createAppSession({ userId: u.id, deviceName: typeof body.device_name === 'string' ? body.device_name : 'App', userAgent: req.headers.get('user-agent'), ip });
  const res: TokenResponse = {
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_in: t.expires_in,
    user: { id: u.id, username: u.username, display_name: u.display_name, email: u.email },
  };
  return json(res);
}
