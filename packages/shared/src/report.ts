/**
 * Melden von Inhalten und Personen (App und Web). Die Meldung geht als E-Mail an
 * die Betreiber der Instanz (REPORT_EMAIL) und wird nicht in der Datenbank gespeichert.
 */

/** page = öffentliche Seite ohne eigenen Datensatz (derzeit nur die Selbstpflück-Karte). */
export type ReportTargetType = 'tree' | 'meadow' | 'photo' | 'user' | 'page';

/**
 * Was gemeldet wird. `id` ist die UUID, bei Baum und Fläche auch die Kurz-ID,
 * bei Personen auch der Benutzername. Alles Weitere ermittelt der Server selbst.
 */
export type ReportTarget = { type: ReportTargetType; id: string };

export type ReportRequest = ReportTarget & { reason?: string | null; description?: string | null };

export const REPORT_REASONS = [
  { value: 'illegal', label: 'Rechtswidrig' },
  { value: 'harassment', label: 'Beleidigung oder Belästigung' },
  { value: 'sexual_violence_hate', label: 'Sexuelles, Gewalt oder Hetze' },
  { value: 'privacy', label: 'Persönliche Daten' },
  { value: 'copyright', label: 'Urheberrecht' },
  { value: 'self_pick', label: 'Falsche Selbstpflück-Freigabe' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Sonstiges' },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['value'];

export const reportReasonLabel = (v: string | null | undefined): string | null => REPORT_REASONS.find((r) => r.value === v)?.label ?? null;

// Bewusst eng: keine Leer-, Steuer- und Trennzeichen, die in Mail-Kopfzeilen eine Bedeutung haben
const CONTACT_RE = /^[\p{L}\p{N}.!#$%&'*+/=?^_`{|}~-]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u;

/** Taugt die Adresse als Kontakt einer Meldung (ohne Anmeldung Pflicht)? */
export const isReportContact = (s: string): boolean => s.length <= 200 && CONTACT_RE.test(s);

/** Höchstlänge der freiwilligen Beschreibung (Zeichen). */
export const REPORT_DESCRIPTION_MAX = 2000;

/** Öffentliche Seite der Selbstpflück-Karte als Meldeziel. */
export const REPORT_PAGE_SELF_PICK = 'selbstpfluecken';

/**
 * Wie eine Instanz Meldungen annimmt:
 * - server: Formular bzw. POST /api/v1/reports, der Server verschickt die Mail
 * - mail: kein SMTP, aber eine Meldeadresse – das eigene Mailprogramm öffnen
 * - off: keine Meldeadresse hinterlegt
 */
export type ReportMode = 'server' | 'mail' | 'off';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ReportMailInput = {
  instanceName: string;
  baseUrl: string;
  path: string;
  label?: string;
  reason?: string | null;
  description?: string | null;
};

/**
 * mailto:-Link zum Melden ohne SMTP (Art. 16 DSA).
 * Gibt null zurück, wenn keine gültige Meldeadresse vorliegt.
 */
export function reportMailtoHref(reportEmail: string, target: ReportMailInput): string | null {
  const email = reportEmail.trim();
  if (!EMAIL_RE.test(email)) return null;
  const cleanPath = target.path.startsWith('/') ? target.path : `/${target.path}`;
  const fullUrl = `${target.baseUrl.replace(/\/+$/, '')}${cleanPath}`;
  const label = target.label?.trim();
  const subject = `[${target.instanceName}] Inhalt melden: ${label || cleanPath}`;
  const reason = reportReasonLabel(target.reason);
  const description = target.description?.trim();
  const body = [
    `Gemeldete Seite: ${fullUrl}`,
    ...(label ? [`Gemeldet: ${label}`] : []),
    '',
    ...(reason || description
      ? [`Grund: ${reason ?? 'nicht angegeben'}`, ...(description ? ['', description] : [])]
      : ['Grund der Meldung (z. B. Urheberrecht, Datenschutz, falsche Selbstpflück-Freigabe, sonstige Rechtsverstöße):']),
    '',
  ].join('\n');
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Blockierte Person (GET /api/v1/blocks). */
export type BlockedUser = { user_id: string; username: string; display_name: string; created_at: string };
