/**
 * PomoKat Design-Tokens (App und Web).
 * Ausgelegt auf Feldeinsatz: hoher Kontrast bei Sonnenlicht, große Schrift,
 * große Touch-Ziele (bedienbar mit Arbeitshandschuhen).
 */
export const colors = {
  bg: '#F4F1EA', // warmes Papierweiß – blendet in der Sonne weniger als reines Weiß
  surface: '#FFFFFF',
  surfaceAlt: '#ECE7DC',
  border: '#C9C1B1',
  text: '#16130F',
  textMuted: '#4F483D',
  primary: '#2F5D1E', // Blattgrün, dunkel genug für Kontrast auf Weiß (AAA)
  primaryDark: '#1F3F13',
  primarySoft: '#DDEBCF',
  accent: '#B3261E', // Apfelrot
  accentSoft: '#F6DAD7',
  warn: '#8A5A00',
  warnSoft: '#FCEBC4',
  info: '#1C4E80',
  infoSoft: '#D6E4F2',
  onPrimary: '#FFFFFF',
  overlay: 'rgba(22,19,15,0.55)',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

/** Mindesthöhe für Bedienelemente (Handschuh-tauglich). */
export const touch = { min: 56, big: 72 };

export const font = {
  small: 15,
  body: 18,
  label: 17,
  title: 22,
  h1: 28,
  huge: 36,
};

/** Markerfarben nach Bestimmungsstatus (Karte in App und Web). */
export const STATUS_MARKER_COLORS = {
  gesichert: colors.primary,
  verdacht: '#E0A100',
  unbestimmt: '#FFFFFF',
  nicht_bestimmbar: '#8FA9C4',
  saemling: '#8FA9C4',
  unterlage: '#8FA9C4',
} as const;
