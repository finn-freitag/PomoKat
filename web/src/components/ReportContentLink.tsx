import { Icon } from '@/components/Icon';
import { env } from '@/lib/env';
import { reportMailtoHref } from '@/lib/report';

/**
 * Dezenter „Inhalt melden“-Button für öffentliche Seiten (Art. 16 DSA).
 * Wird nur angezeigt, wenn REPORT_EMAIL in der .env konfiguriert ist.
 */
export function ReportContentLink({ path, label }: { path: string; label?: string }) {
  const href = reportMailtoHref(env.reportEmail, { instanceName: env.instanceName, baseUrl: env.baseUrl, path, label });
  if (!href) return null;
  return (
    <a className="btn ghost compact" href={href} style={{ color: 'var(--muted)', fontWeight: 600 }}>
      <Icon name="flag-outline" size={18} /> Inhalt melden
    </a>
  );
}
