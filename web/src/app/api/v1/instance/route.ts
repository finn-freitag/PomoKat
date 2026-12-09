import { SYNC_PROTOCOL_VERSION, type InstanceInfo } from '@pomokat/shared';
import { json } from '@/lib/api';
import { APP_VERSION, env } from '@/lib/env';

/** Öffentliche Infos zur Instanz (die App prüft damit die Server-URL). */
export function GET() {
  const info: InstanceInfo = { name: env.instanceName, version: APP_VERSION, signup_enabled: env.allowSignup, signup_url: `${env.baseUrl}/signup`, protocol: SYNC_PROTOCOL_VERSION };
  return json({ ...info, pomokat: true });
}
