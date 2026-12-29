import { getUser } from '@/lib/auth/current';
import { reportChannel } from '@/lib/reports';
import { ReportButton, type ReportOption } from './ReportButton';

/**
 * Dezenter „Melden“-Knopf (Art. 16 DSA) für öffentliche Seiten und fremde Inhalte im
 * angemeldeten Bereich. Erscheint nur, wenn REPORT_EMAIL in der .env gesetzt ist;
 * mit SMTP als Formular, sonst als mailto-Link.
 */
export async function ReportContentLink({ options, path, mailLabel, text }: { options: ReportOption[]; path: string; mailLabel: string; text?: string }) {
  const channel = reportChannel(!!(await getUser()));
  if (!channel || !options.length) return null;
  return <ReportButton channel={channel} options={options} path={path} mailLabel={mailLabel} text={text} />;
}
