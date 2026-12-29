import type { ReportRequest } from '@pomokat/shared';
import { apiError, json, readJson, withAuth } from '@/lib/api';
import { submitReport } from '@/lib/reports';

/** Inhalt oder Person melden (App): geht per E-Mail an die Betreiber der Instanz. */
export const POST = withAuth(async (req, auth) => {
  const b = await readJson<Partial<ReportRequest>>(req);
  if (!b || typeof b !== 'object') return apiError('Ungültige Daten', 400);
  const r = await submitReport(b, { user: auth.user });
  return r.ok ? json({ ok: true }) : apiError(r.error, r.status);
});
