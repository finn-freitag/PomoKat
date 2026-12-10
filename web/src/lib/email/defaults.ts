/** Standard-Texte und Grenzen für die konfigurierbare E-Mail-Vorlage (Anrede & Grußformel). */

export const DEFAULT_EMAIL_GREETING = 'Hallo {name},';
export const DEFAULT_EMAIL_CLOSING = 'Viele Grüße\n{instance}';
export const MAX_EMAIL_TEMPLATE_LEN = 1000;

export type EmailTemplateSettings = {
  greeting: string;
  closing: string;
};

/** Zeilenenden vereinheitlichen und führende/abschließende Leerzeilen entfernen. */
export function normalizeEmailTemplatePart(s: string): string {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, '')
    .trim();
}
