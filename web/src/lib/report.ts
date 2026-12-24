const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ReportTarget = {
  instanceName: string;
  baseUrl: string;
  path: string;
  label?: string;
};

/**
 * Erzeugt einen mailto:-Link zum Melden rechtswidriger Inhalte (Art. 16 DSA).
 * Gibt null zurück, wenn keine gültige Melde-E-Mail konfiguriert ist.
 */
export function reportMailtoHref(reportEmail: string, target: ReportTarget): string | null {
  const email = reportEmail.trim();
  if (!EMAIL_RE.test(email)) return null;
  const cleanPath = target.path.startsWith('/') ? target.path : `/${target.path}`;
  const fullUrl = `${target.baseUrl.replace(/\/+$/, '')}${cleanPath}`;
  const subject = `[${target.instanceName}] Inhalt melden: ${target.label?.trim() || cleanPath}`;
  const body = [
    `Gemeldete Seite: ${fullUrl}`,
    '',
    'Grund der Meldung (z. B. Urheberrecht, Datenschutz, falsche Selbstpflück-Freigabe, sonstige Rechtsverstöße):',
    '',
  ].join('\n');
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
