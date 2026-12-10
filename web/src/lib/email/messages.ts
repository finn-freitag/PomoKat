import { DEFAULT_EMAIL_CLOSING, DEFAULT_EMAIL_GREETING } from './defaults';
import { fillPlaceholders, markdownToEmailHtml, type EmailContent } from './template';

/**
 * Inhalte aller E-Mails der PomoKat-Cloud. Reine Funktionen: Versand und
 * Vorlage (Logo, Layout) kommen aus lib/mail.ts bzw. template.ts.
 */

type Who = { display_name: string; username: string };
export type EmailCtx = {
  instanceName: string;
  baseUrl: string;
  greetingTemplate?: string;
  closingTemplate?: string;
};

function templateParts(u: Who, c: EmailCtx): Pick<EmailContent, 'greeting' | 'closing'> {
  const extra = { instanceName: c.instanceName };
  return {
    greeting: fillPlaceholders(c.greetingTemplate ?? DEFAULT_EMAIL_GREETING, u, extra),
    closing: fillPlaceholders(c.closingTemplate ?? DEFAULT_EMAIL_CLOSING, u, extra),
  };
}

export function verifyEmail(u: Who, link: string, c: EmailCtx): EmailContent {
  return {
    subject: `Willkommen bei ${c.instanceName} – bitte E-Mail-Adresse bestätigen`,
    preheader: 'Ein Klick noch, dann ist dein Konto startklar.',
    heading: 'Willkommen bei PomoKat!',
    ...templateParts(u, c),
    blocks: [
      { type: 'p', text: `schön, dass du dabei bist! Bitte bestätige noch kurz, dass diese E-Mail-Adresse dir gehört – dann ist dein Konto @${u.username} bei ${c.instanceName} vollständig eingerichtet.` },
      { type: 'button', label: 'E-Mail-Adresse bestätigen', url: link },
      { type: 'p', text: 'Danach kannst du direkt loslegen:' },
      {
        type: 'list',
        items: [
          'Flächen auf dem Luftbild einzeichnen und Bäume setzen',
          'Sorten bestimmen, Schnitt, Pflege und Ertrag erfassen',
          'QR-Plaketten für Bäume und Flächen drucken',
          'Mit der PomoKat-App auch offline auf der Wiese arbeiten – alles wird synchronisiert',
        ],
      },
      { type: 'note', text: 'Der Link ist 72 Stunden gültig. Du hast dich nicht registriert? Dann ignoriere diese E-Mail einfach – ohne Bestätigung passiert nichts.' },
    ],
    reason: `Du erhältst diese E-Mail, weil mit dieser Adresse ein Konto bei ${c.instanceName} angelegt wurde.`,
  };
}

/** Neue E-Mail-Adresse bestätigen (nach Änderung in den Kontoeinstellungen). */
export function changedEmailVerify(u: Who, link: string, c: EmailCtx): EmailContent {
  return {
    subject: `${c.instanceName}: Neue E-Mail-Adresse bestätigen`,
    preheader: 'Bitte bestätige die neue E-Mail-Adresse deines Kontos.',
    heading: 'Neue E-Mail-Adresse bestätigen',
    ...templateParts(u, c),
    blocks: [
      { type: 'p', text: `für dein Konto @${u.username} wurde diese E-Mail-Adresse eingetragen. Bitte bestätige sie mit einem Klick:` },
      { type: 'button', label: 'Adresse bestätigen', url: link },
      { type: 'note', text: 'Der Link ist 72 Stunden gültig. Du hast das nicht veranlasst? Dann ignoriere diese E-Mail.' },
    ],
    reason: `Du erhältst diese E-Mail, weil diese Adresse für ein Konto bei ${c.instanceName} eingetragen wurde.`,
  };
}

/** Hinweis an die bisherige Adresse, wenn eine neue eingetragen wurde. */
export function emailChangeRequestedEmail(u: Who, newEmail: string, c: EmailCtx): EmailContent {
  return {
    subject: `${c.instanceName}: Änderung deiner E-Mail-Adresse`,
    preheader: 'Für dein Konto wurde eine neue E-Mail-Adresse eingetragen.',
    heading: 'E-Mail-Adresse wird geändert',
    ...templateParts(u, c),
    blocks: [
      { type: 'p', text: `für dein Konto @${u.username} wurde die neue E-Mail-Adresse ${newEmail} eingetragen. Sie wird erst übernommen, wenn sie über den Link in der Mail an die neue Adresse bestätigt wird – bis dahin bleibt diese Adresse aktiv.` },
      { type: 'p', text: 'Warst du das? Dann ist alles in Ordnung und du musst nichts weiter tun.' },
      { type: 'note', text: `Warst du das nicht, ändere bitte sofort dein Passwort (dabei werden alle Geräte abgemeldet) und trage in den Einstellungen wieder diese Adresse ein. Bei Fragen wende dich an die Betreiber von ${c.instanceName}.` },
      { type: 'button', label: 'Zur Anmeldung', url: `${c.baseUrl}/login` },
    ],
    reason: `Du erhältst diese Sicherheitsbenachrichtigung zu deinem Konto bei ${c.instanceName}.`,
  };
}

/** Registrierung mit einer Adresse, für die es schon ein Konto gibt. */
export function accountExistsEmail(u: Who, c: EmailCtx): EmailContent {
  return {
    subject: `${c.instanceName}: Du hast bereits ein Konto`,
    preheader: 'Mit dieser E-Mail-Adresse gibt es schon ein Konto.',
    heading: 'Du hast bereits ein Konto',
    ...templateParts(u, c),
    blocks: [
      { type: 'p', text: `gerade wurde versucht, mit dieser E-Mail-Adresse ein neues Konto bei ${c.instanceName} anzulegen. Es gibt aber schon dein Konto @${u.username}.` },
      { type: 'p', text: 'Falls du dein Passwort vergessen hast, kannst du über die Anmeldeseite ein neues festlegen.' },
      { type: 'button', label: 'Passwort vergessen?', url: `${c.baseUrl}/forgot` },
      { type: 'note', text: 'Du hast nichts angefordert? Dann kannst du diese E-Mail ignorieren – an deinem Konto ändert sich nichts.' },
    ],
    reason: `Du erhältst diese E-Mail, weil mit dieser Adresse eine Registrierung bei ${c.instanceName} versucht wurde.`,
  };
}

export function resetEmail(u: Who, link: string, c: EmailCtx): EmailContent {
  return {
    subject: `${c.instanceName}: Neues Passwort festlegen`,
    preheader: 'Über den Link in dieser E-Mail kannst du ein neues Passwort setzen.',
    heading: 'Passwort zurücksetzen',
    ...templateParts(u, c),
    blocks: [
      { type: 'p', text: `für dein Konto @${u.username} wurde ein neues Passwort angefordert. Über den folgenden Button kannst du es festlegen:` },
      { type: 'button', label: 'Neues Passwort festlegen', url: link },
      { type: 'p', text: 'Nach dem Ändern wirst du aus Sicherheitsgründen auf allen Geräten abgemeldet und meldest dich dort mit dem neuen Passwort wieder an – auch in der App.' },
      { type: 'note', text: 'Der Link ist 2 Stunden gültig und funktioniert nur einmal. Du hast das nicht angefordert? Dann kannst du diese E-Mail ignorieren – dein Passwort bleibt unverändert.' },
    ],
    reason: `Du erhältst diese E-Mail, weil auf ${c.baseUrl.replace(/^https?:\/\//, '')} ein neues Passwort für dein Konto angefordert wurde.`,
  };
}

export function passwordChangedEmail(u: Who, c: EmailCtx): EmailContent {
  return {
    subject: `${c.instanceName}: Dein Passwort wurde geändert`,
    preheader: 'Zur Sicherheit: Das Passwort deines Kontos wurde gerade geändert.',
    heading: 'Passwort geändert',
    ...templateParts(u, c),
    blocks: [
      { type: 'p', text: `das Passwort deines Kontos @${u.username} wurde soeben geändert. Alle Geräte wurden abgemeldet.` },
      { type: 'p', text: 'Warst du das? Dann ist alles in Ordnung und du musst nichts weiter tun.' },
      { type: 'note', text: `Warst du das nicht, setze bitte sofort ein neues Passwort über „Passwort vergessen“ auf der Anmeldeseite und wende dich an die Betreiber von ${c.instanceName}.` },
      { type: 'button', label: 'Zur Anmeldung', url: `${c.baseUrl}/login` },
    ],
    reason: `Du erhältst diese Sicherheitsbenachrichtigung zu deinem Konto bei ${c.instanceName}.`,
  };
}

/** Nachricht der Administration (Markdown) an einzelne oder alle Nutzer. */
export function adminEmail(u: Who, msg: { subject: string; body: string }, c: EmailCtx): EmailContent {
  const extra = { instanceName: c.instanceName };
  const subject = fillPlaceholders(msg.subject, u, extra);
  const body = fillPlaceholders(msg.body, u, extra);
  return {
    subject,
    preheader: body.replace(/[#*_>`[\]()-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120),
    heading: subject,
    ...templateParts(u, c),
    blocks: [{ type: 'html', html: markdownToEmailHtml(body), text: body }],
    reason: `Du erhältst diese Nachricht der Administration, weil du ein Konto (@${u.username}) bei ${c.instanceName} hast.`,
  };
}
