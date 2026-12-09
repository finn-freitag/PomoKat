export const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/** ISO-Datum (YYYY-MM-DD) in lokaler Zeit. */
export function todayIso(): string {
  return toIsoDate(new Date());
}

export function toIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '–';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!d) return iso;
  return `${d}.${m}.${y}`;
}

export function yearOf(iso: string): number {
  return Number(iso.slice(0, 4));
}

/** Tage zwischen zwei lokalen Kalenderdaten (unabhängig von Uhrzeit und Zeitzone). */
function localDayNumber(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

/** "vor 3 Tagen", "vor 2 Jahren" … (Datum wird als lokales Kalenderdatum gelesen). */
export function relativeFromNow(iso?: string | null, now: Date = new Date()): string {
  if (!iso) return 'nie';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return 'nie';
  const days = localDayNumber(now) - localDayNumber(new Date(y, m - 1, d));
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 30) return `vor ${days} Tagen`;
  const months = Math.floor(days / 30.4);
  if (months < 12) return months === 1 ? 'vor 1 Monat' : `vor ${months} Monaten`;
  const years = Math.floor(days / 365.25);
  return years === 1 ? 'vor 1 Jahr' : `vor ${years} Jahren`;
}

/** Gibt es diesen Kalendertag (z. B. kein 31.04., 29.02. nur in Schaltjahren)? */
export function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (y < 1000 || y > 9999 || m < 1 || m > 12 || d < 1) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Prüft einen ISO-Datumsanfang YYYY-MM-DD auf einen gültigen Kalendertag. */
export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return !!m && isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

/**
 * Bei Datums-Eingabe tolerant: "3.10.2025", "03.10.25", "2025-10-03", "2025" → ISO.
 * Ein reines Jahr ergibt den 1. Januar. Zweistellige Jahre: bis zum aktuellen
 * Jahr 20xx, darüber 19xx. Ungültige Kalendertage ergeben null.
 */
export function parseGermanDate(input: string, now: Date = new Date()): string | null {
  const s = input.trim();
  const p = (n: number) => String(n).padStart(2, '0');
  let y: number, mo: number, d: number;
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) {
    [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/))) {
    [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (m[3].length === 2) y += y > now.getFullYear() % 100 ? 1900 : 2000;
  } else if ((m = s.match(/^(\d{4})$/))) {
    [y, mo, d] = [Number(m[1]), 1, 1];
  } else return null;
  if (!isValidCalendarDate(y, mo, d)) return null;
  return `${y}-${p(mo)}-${p(d)}`;
}
