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

/** "vor 3 Tagen", "vor 2 Jahren" … */
export function relativeFromNow(iso?: string | null): string {
  if (!iso) return 'nie';
  const days = Math.floor((Date.now() - new Date(iso.slice(0, 10)).getTime()) / 86400000);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 30) return `vor ${days} Tagen`;
  const months = Math.floor(days / 30.4);
  if (months < 12) return months === 1 ? 'vor 1 Monat' : `vor ${months} Monaten`;
  const years = Math.floor(days / 365.25);
  return years === 1 ? 'vor 1 Jahr' : `vor ${years} Jahren`;
}

/** Bei Datums-Eingabe tolerant: "3.10.2025", "2025-10-03", "2025" → ISO. */
export function parseGermanDate(input: string): string | null {
  const s = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  return null;
}
