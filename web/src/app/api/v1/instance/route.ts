import { SYNC_DATA_VERSION, SYNC_PROTOCOL_VERSION, type InstanceInfo } from '@pomokat/shared';
import { json } from '@/lib/api';
import { APP_VERSION, env } from '@/lib/env';
import { reportMode } from '@/lib/reports';

/** Öffentliche Infos zur Instanz (die App prüft damit die Server-URL). */
export function GET() {
  const mode = reportMode();
  const info: InstanceInfo = {
    name: env.instanceName,
    version: APP_VERSION,
    signup_enabled: env.allowSignup,
    signup_url: `${env.baseUrl}/signup`,
    protocol: SYNC_PROTOCOL_VERSION,
    data_version: SYNC_DATA_VERSION,
    report_mode: mode,
    ...(mode === 'mail' ? { report_email: env.reportEmail } : {}),
    terms: !!env.terms.trim(),
    blocking: true,
  };
  return json({ ...info, pomokat: true });
}
