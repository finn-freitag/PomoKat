/**
 * Texte der Oberfläche. Derzeit nur Deutsch; weitere Sprachen lassen sich als
 * zusätzliche Wörterbücher mit denselben Schlüsseln ergänzen.
 */
export const LOCALE = 'de-DE';

const de = {
  'nav.map': 'Karte',
  'nav.trees': 'Bäume',
  'nav.meadows': 'Flächen',
  'nav.stats': 'Auswertung',
  'nav.work': 'Einsätze',
  'nav.tasks': 'Planung',
  'nav.plaques': 'QR-Plaketten',
  'nav.varieties': 'Sorten',
  'nav.shares': 'Freigaben',
  'nav.profile': 'Profil',
  'nav.settings': 'Konto',
  'nav.admin': 'Admin',
  'nav.login': 'Anmelden',
  'nav.signup': 'Registrieren',
  'nav.logout': 'Abmelden',
  'nav.dashboard': 'Zur Übersicht',
  'nav.selfpick': 'Selbstpflücken',
  'nav.features': 'Funktionen',
  'nav.download': 'App laden',
  'nav.help': 'Hilfe & FAQ',
  'nav.selfhost': 'Selbst hosten',
  'footer.imprint': 'Impressum',
  'footer.privacy': 'Datenschutz',
  'footer.terms': 'Nutzungsbedingungen',
  'footer.source': 'Quellcode',
  'auth.email': 'E-Mail-Adresse',
  'auth.identifier': 'E-Mail oder Benutzername',
  'auth.password': 'Passwort',
  'auth.username': 'Benutzername',
  'auth.displayName': 'Anzeigename',
  'common.save': 'Speichern',
  'common.cancel': 'Abbrechen',
  'common.delete': 'Löschen',
  'common.edit': 'Bearbeiten',
  'common.back': 'Zurück',
  'common.loading': 'Lädt …',
  'common.sharedBy': 'geteilt von',
} as const;

export type MessageKey = keyof typeof de;

const dictionaries: Record<string, Record<MessageKey, string>> = { de };

export function t(key: MessageKey, locale = 'de'): string {
  return dictionaries[locale]?.[key] ?? de[key];
}

export const fmtNumber = (n: number, digits = 0) => n.toLocaleString(LOCALE, { maximumFractionDigits: digits });
export const fmtDateTime = (d: Date | string) => new Date(d).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });
