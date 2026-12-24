/**
 * Usernames dienen als URL-Pfad der Profilseite (/<username>).
 * Erlaubt: 3–30 Zeichen a-z, 0-9, - und _. Groß-/Kleinschreibung wird
 * ignoriert (gespeichert wird immer kleingeschrieben).
 */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;

/** Eigene Routen und naheliegende Systemnamen – nie als Username vergeben. */
export const RESERVED_USERNAMES = new Set([
  'login', 'logout', 'signup', 'register', 'registrieren', 'anmelden', 'abmelden', 'api', 'b', 'app', 'admin', 'administrator',
  'settings', 'einstellungen', 'dashboard', 'impressum', 'datenschutz', 'nutzungsbedingungen', 'privacy', 'imprint', 'legal', 'agb', 'terms',
  'forgot', 'reset', 'verify', 'passwort', 'password', 'konto', 'account', 'profile', 'profil', 'static', 'public', '_next',
  'assets', 'images', 'img', 'favicon', 'robots', 'sitemap', 'manifest', 'icon', 'apple-icon', 'opengraph-image',
  'download', 'downloads', 'apk', 'docs', 'doku', 'hilfe', 'help', 'support', 'about', 'ueber', 'kontakt', 'contact',
  'funktionen', 'features', 'mitmachen', 'beitragen', 'contributing', 'faq', 'anleitung', 'install', 'installieren', 'screenshots',
  'pomokat', 'root', 'system', 'null', 'undefined', 'me', 'ich', 'user', 'users', 'u', 'w', 'www', 'mail', 'cloud', 'selfhost',
  'selbsthosten', 'selbstpfluecken', 'health', 'status', 'baum', 'baeume', 'flaeche', 'flaechen', 'sorten', 'qr', 'share', 'shares', 'freigaben',
]);

export type UsernameError = 'length' | 'chars' | 'reserved' | 'edge';

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

/** Prüft einen Username. Gibt null zurück, wenn er gültig ist. */
export function validateUsername(input: string): UsernameError | null {
  const u = normalizeUsername(input);
  if (u.length < USERNAME_MIN || u.length > USERNAME_MAX) return 'length';
  if (!/^[a-z0-9_-]+$/.test(u)) return 'chars';
  if (/^[-_]|[-_]$/.test(u)) return 'edge';
  if (RESERVED_USERNAMES.has(u)) return 'reserved';
  return null;
}

export const USERNAME_ERROR_TEXT: Record<UsernameError, string> = {
  length: `Der Benutzername muss ${USERNAME_MIN}–${USERNAME_MAX} Zeichen lang sein.`,
  chars: 'Erlaubt sind nur Kleinbuchstaben a–z, Ziffern, Bindestrich und Unterstrich.',
  edge: 'Der Benutzername darf nicht mit - oder _ beginnen oder enden.',
  reserved: 'Dieser Benutzername ist reserviert.',
};
