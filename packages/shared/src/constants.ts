import { colors } from './theme';
import type {
  BloomTime,
  CareState,
  DeterminationMethod,
  HarvestUnit,
  CrownForm,
  DamageType,
  DeterminationStatus,
  HabitatFeature,
  LogType,
  PhotoKind,
  PositionVisibility,
  PublicVisibility,
  Species,
  StemForm,
  TreeStatus,
} from './types';

/**
 * Fachliche Konstanten für App und Web. Icon-Namen stammen aus den
 * „Material Design Icons“ (App: MaterialCommunityIcons, Web: @mdi/js).
 */

/**
 * Stammformen nach Stammhöhe (Gütebestimmungen bzw. NABU/LfL). Einträge mit
 * `legacy` sind Altwerte älterer Versionen: weiterhin gültig und lesbar, werden
 * aber nicht mehr zur Auswahl angeboten (siehe CROWN_FORMS).
 */
export const STEM_FORMS: { value: StemForm; label: string; hint: string; legacy?: boolean }[] = [
  { value: 'hochstamm', label: 'Hochstamm', hint: 'Stamm ≥ 1,60 m (Neupflanzung ≥ 1,80 m)' },
  { value: 'halbstamm', label: 'Halbstamm', hint: 'ca. 1,00–1,40 m' },
  { value: 'viertelstamm', label: 'Viertelstamm', hint: '0,60–1,00 m' },
  { value: 'busch', label: 'Busch', hint: '0,40–0,60 m' },
  { value: 'sonstige', label: 'Sonstige', hint: '' },
  { value: 'spindel', label: 'Spindel', hint: 'Kronenform – jetzt unter „Kronenform“', legacy: true },
  { value: 'spalier', label: 'Spalier', hint: 'Kronenform – jetzt unter „Kronenform“', legacy: true },
];

/** Zur Auswahl angebotene Stammformen (ohne Altwerte). */
export const STEM_FORM_CHOICES = STEM_FORMS.filter((s) => !s.legacy);

/** Altwerte der Stammform, die eigentlich Kronenformen sind (Überführung in crown_form). */
export const LEGACY_STEM_CROWN_FORMS: readonly StemForm[] = ['spindel', 'spalier'];

export const stemFormLabel = (s: StemForm | null | undefined) => STEM_FORMS.find((f) => f.value === s)?.label ?? '–';

/** Kronen- bzw. Erziehungsformen (optional, unabhängig von der Stammhöhe). */
export const CROWN_FORMS: { value: CrownForm; label: string; hint: string }[] = [
  { value: 'pyramidenkrone', label: 'Pyramidenkrone', hint: 'Öschbergkrone, Mitte mit 3–4 Leitästen' },
  { value: 'oeschberg_palmer', label: 'Oeschberg-Palmer', hint: 'flach ausgebildete Leitäste' },
  { value: 'hohlkrone', label: 'Hohlkrone', hint: 'ohne Mitte, offen' },
  { value: 'naturkrone', label: 'Naturkrone', hint: 'Rundkrone, wenig geformt' },
  { value: 'spindel', label: 'Spindel', hint: 'schwach wachsend, Stamm ca. 40–60 cm' },
  { value: 'spalier', label: 'Spalier', hint: 'an Wand/Gerüst' },
  { value: 'saeule', label: 'Säule', hint: 'Säulenapfel' },
  { value: 'verwildert', label: 'Ungepflegt / verwildert', hint: 'Krone ohne erkennbare Form' },
  { value: 'sonstige', label: 'Sonstige', hint: '' },
];

export const crownFormLabel = (c: CrownForm | null | undefined) => CROWN_FORMS.find((f) => f.value === c)?.label ?? '–';

/**
 * Gängige Apfel-Unterlagen als Schnellauswahl (Freitext bleibt möglich).
 * Stark wachsende (Hochstamm-taugliche) zuerst, schwach wachsende M 26/M 9 am Ende.
 */
export const ROOTSTOCKS = ['Sämling', 'Bittenfelder Sämling', 'A 2', 'MM 111', 'M 25', 'MM 106', 'M 4', 'M 7', 'M 26', 'M 9', 'Unbekannt'];

// ───────────────────────── Obstarten ─────────────────────────

export type SpeciesDef = { value: Species; label: string; plural: string; icon: string; rootstocks: string[] };

/**
 * Obstarten des Streuobstbaus. `rootstocks` = Unterlagen-Schnellauswahl je Art
 * (stark wachsende zuerst; Freitext bleibt immer möglich).
 */
export const SPECIES: SpeciesDef[] = [
  { value: 'apfel', label: 'Apfel', plural: 'Äpfel', icon: 'food-apple-outline', rootstocks: ROOTSTOCKS },
  {
    value: 'birne',
    label: 'Birne',
    plural: 'Birnen',
    icon: 'fruit-pear',
    rootstocks: ['Birnensämling', 'Kirchensaller Mostbirne', 'Pyrodwarf', 'Quitte A', 'Quitte C', 'Unbekannt'],
  },
  {
    value: 'suesskirsche',
    label: 'Süßkirsche',
    plural: 'Süßkirschen',
    icon: 'fruit-cherries',
    rootstocks: ['Vogelkirsche (Sämling)', 'F 12/1', 'Colt', 'Prunus mahaleb', 'GiSelA 5', 'Unbekannt'],
  },
  {
    value: 'sauerkirsche',
    label: 'Sauerkirsche',
    plural: 'Sauerkirschen',
    icon: 'fruit-cherries',
    rootstocks: ['Vogelkirsche (Sämling)', 'F 12/1', 'Prunus mahaleb', 'Colt', 'GiSelA 5', 'Unbekannt'],
  },
  {
    value: 'zwetschge',
    label: 'Zwetschge / Pflaume',
    plural: 'Zwetschgen & Pflaumen',
    icon: 'egg-outline',
    rootstocks: ['Myrobalane (Sämling)', 'St. Julien A', 'Brompton', 'Wavit', 'Unbekannt'],
  },
  {
    value: 'mirabelle',
    label: 'Mirabelle / Reneklode',
    plural: 'Mirabellen & Renekloden',
    icon: 'circle-medium',
    rootstocks: ['Myrobalane (Sämling)', 'St. Julien A', 'Brompton', 'Wavit', 'Unbekannt'],
  },
  { value: 'quitte', label: 'Quitte', plural: 'Quitten', icon: 'fruit-pear', rootstocks: ['Quitte A', 'Weißdorn', 'Sämling', 'Unbekannt'] },
  { value: 'walnuss', label: 'Walnuss', plural: 'Walnüsse', icon: 'peanut-outline', rootstocks: ['Sämling (Juglans regia)', 'Schwarznuss (J. nigra)', 'Unbekannt'] },
  { value: 'speierling', label: 'Speierling / Elsbeere', plural: 'Speierlinge & Elsbeeren', icon: 'tree-outline', rootstocks: ['Sämling', 'Unbekannt'] },
  { value: 'sonstige', label: 'Sonstige', plural: 'Sonstige', icon: 'leaf', rootstocks: ['Sämling', 'Unbekannt'] },
];

export const SPECIES_VALUES = SPECIES.map((s) => s.value);

export const DEFAULT_SPECIES: Species = 'apfel';

/** Obstart mit Rückfall: fehlend = Apfel (Altbestand), unbekannt (neuere Version) = Sonstige. */
export const speciesDef = (s: string | null | undefined): SpeciesDef =>
  s == null || s === '' ? SPECIES[0] : (SPECIES.find((d) => d.value === s) ?? SPECIES[SPECIES.length - 1]);

export const speciesLabel = (s: string | null | undefined) => speciesDef(s).label;

/** Unterlagen-Schnellauswahl für eine Obstart. */
export const rootstocksFor = (s: string | null | undefined) => speciesDef(s).rootstocks;

// ───────────────────────── Baumzustand ─────────────────────────

export type TreeStatusDef = { value: TreeStatus; label: string; hint: string; gone: boolean };

/** Zustand/Abgang. `gone` = abgegangen (standardmäßig ausgeblendet, aber nicht gelöscht). */
export const TREE_STATUSES: TreeStatusDef[] = [
  { value: 'lebend', label: 'Lebend', hint: '', gone: false },
  { value: 'abgaengig', label: 'Abgängig', hint: 'stirbt ab, Nachpflanzung einplanen', gone: false },
  { value: 'abgestorben', label: 'Abgestorben', hint: 'tot, steht ggf. noch (Totholz)', gone: true },
  { value: 'gefaellt', label: 'Gefällt / entfernt', hint: 'nicht mehr vorhanden', gone: true },
];

export const TREE_STATUS_VALUES = TREE_STATUSES.map((s) => s.value);

export const DEFAULT_TREE_STATUS: TreeStatus = 'lebend';

export const treeStatusDef = (s: string | null | undefined): TreeStatusDef => TREE_STATUSES.find((d) => d.value === s) ?? TREE_STATUSES[0];

/** Abgegangen (abgestorben oder gefällt)? Unbekannte Werte zählen als lebend. */
export const isGoneStatus = (s: string | null | undefined) => treeStatusDef(s).gone;

/** Werte, die als abgegangen gelten (für SQL-Filter). */
export const GONE_TREE_STATUSES: TreeStatus[] = TREE_STATUSES.filter((s) => s.gone).map((s) => s.value);

/** SQL-Bedingung „nicht abgegangen“ für eine Spalte tree_status (SQLite und Postgres). */
export const notGoneSql = (column: string) => `(${column} IS NULL OR ${column} NOT IN (${GONE_TREE_STATUSES.map((s) => `'${s}'`).join(', ')}))`;

/** Vitalität 1–4 (vereinfacht nach Roloff). */
export const VITALITY: { value: number; label: string; hint: string }[] = [
  { value: 1, label: 'Vital', hint: 'dichte Krone, guter Zuwachs' },
  { value: 2, label: 'Leicht geschwächt', hint: 'geringer Zuwachs, einzelne dürre Äste' },
  { value: 3, label: 'Deutlich geschwächt', hint: 'lichte Krone, Totholz, Rindenschäden' },
  { value: 4, label: 'Stark geschädigt / absterbend', hint: 'überwiegend abgestorben' },
];

export const vitalityLabel = (v: number | null | undefined) => VITALITY.find((x) => x.value === v)?.label ?? '–';

export const CARE_STATES: { value: CareState; label: string; hint: string }[] = [
  { value: 'gepflegt', label: 'Gepflegt', hint: 'regelmäßiger Schnitt' },
  { value: 'pflegerueckstand', label: 'Pflegerückstand', hint: 'Schnitt seit Jahren überfällig' },
  { value: 'verwildert', label: 'Verwildert', hint: 'lange ungepflegt, Krone verdichtet' },
];

export const careStateLabel = (c: string | null | undefined) => CARE_STATES.find((x) => x.value === c)?.label ?? '–';

// ───────────────────────── Baumkataster-Maße ─────────────────────────

/**
 * Plausibilitätsgrenzen der Maße (Validierung im Server, Eingabe in App und
 * Web). `step` = Eingabeschritt; Meterangaben werden auf 0,1 m gerundet.
 */
export const MEASURE_LIMITS = {
  trunk_circumference_cm: { label: 'Stammumfang', unit: 'cm', hint: 'in 1 m Höhe gemessen', min: 1, max: 1500, step: 1 },
  trunk_height_cm: { label: 'Stammhöhe', unit: 'cm', hint: 'Boden bis Kronenansatz', min: 10, max: 600, step: 5 },
  tree_height_m: { label: 'Baumhöhe', unit: 'm', hint: '', min: 0.3, max: 50, step: 0.5 },
  crown_diameter_m: { label: 'Kronendurchmesser', unit: 'm', hint: '', min: 0.3, max: 50, step: 0.5 },
} as const;

export type MeasureField = keyof typeof MEASURE_LIMITS;

export const MEASURE_FIELDS = Object.keys(MEASURE_LIMITS) as MeasureField[];

/** Formatiert ein Maß mit Einheit (deutsches Dezimalkomma), '–' wenn leer. */
export function formatMeasure(field: MeasureField, v: number | null | undefined): string {
  if (v == null) return '–';
  const l = MEASURE_LIMITS[field];
  const n = l.unit === 'm' ? (Math.round(v * 10) / 10).toLocaleString('de-DE') : String(Math.round(v));
  return `${n} ${l.unit}`;
}

/** Alter in Jahren aus dem Pflanzjahr (null ohne Pflanzjahr). */
export function treeAge(plantingYear: number | null | undefined, now = new Date()): number | null {
  if (plantingYear == null) return null;
  const age = now.getFullYear() - plantingYear;
  return age >= 0 ? age : null;
}

/** „1950“ bzw. „ca. 1950“ bei geschätztem Pflanzjahr, mit Alter. */
export function formatPlantingYear(year: number | null | undefined, estimated: number | boolean | null | undefined, now = new Date()): string {
  if (year == null) return '–';
  const age = treeAge(year, now);
  return `${estimated ? 'ca. ' : ''}${year}${age != null && age > 0 ? ` (${estimated ? 'ca. ' : ''}${age} Jahre)` : ''}`;
}

// ───────────────────────── Schäden & Habitat ─────────────────────────

export type DamageDef = { value: DamageType; label: string; hint?: string; notice?: string; gradeLabel?: string };

/** Schweregrade (bei der Mistel: Befallsgrad). */
export const DAMAGE_GRADES: { value: number; label: string }[] = [
  { value: 1, label: 'gering' },
  { value: 2, label: 'mittel' },
  { value: 3, label: 'stark' },
];

export const FIRE_BLIGHT_NOTICE =
  'Feuerbrand ist ein geregelter Quarantäne- bzw. Schadorganismus. Verdachtsfälle bitte dem Pflanzenschutzdienst des Landes melden (je nach Bundesland meldepflichtig). Befallene Triebe nicht ohne Rücksprache schneiden, Werkzeug nach der Arbeit desinfizieren.';

export const DAMAGE_TYPES: DamageDef[] = [
  { value: 'schorf', label: 'Schorf' },
  { value: 'mehltau', label: 'Mehltau' },
  { value: 'obstbaumkrebs', label: 'Obstbaumkrebs' },
  { value: 'feuerbrand', label: 'Feuerbrand (Verdacht)', notice: FIRE_BLIGHT_NOTICE },
  { value: 'mistel', label: 'Mistel', gradeLabel: 'Befallsgrad', hint: 'gering = einzelne Büsche, stark = Krone durchsetzt' },
  { value: 'wuehlmaus', label: 'Wühlmaus' },
  { value: 'rindenschaden', label: 'Rindenschäden', hint: 'Verbiss, Frostriss, Sonnenbrand, mechanisch' },
  { value: 'stammfaeule', label: 'Stammfäule / Hohlstamm' },
  { value: 'pilzbefall', label: 'Pilzbefall' },
  { value: 'blutlaus', label: 'Blutlaus' },
  { value: 'gespinstmotte', label: 'Gespinstmotte' },
  { value: 'sonstiges', label: 'Sonstiger Schaden', hint: 'bitte in den Notizen beschreiben' },
];

export const DAMAGE_TYPE_VALUES = DAMAGE_TYPES.map((d) => d.value);

export const damageDef = (d: string): DamageDef | undefined => DAMAGE_TYPES.find((x) => x.value === d);

/** Bekannte Schäden in Listenreihenfolge (unbekannte Schlüssel/Grade werden übergangen). */
export function damageEntries(d: Partial<Record<string, number>> | null | undefined): { def: DamageDef; grade: number }[] {
  if (!d) return [];
  return DAMAGE_TYPES.filter((t) => typeof d[t.value] === 'number').map((def) => ({ def, grade: d[def.value] as number }));
}

/** „Schorf (mittel), Mistel (Befallsgrad stark)“ */
export function formatDamages(d: Partial<Record<string, number>> | null | undefined): string {
  const list = damageEntries(d).map(({ def, grade }) => {
    const g = DAMAGE_GRADES.find((x) => x.value === grade)?.label;
    return g ? `${def.label} (${def.gradeLabel ? `${def.gradeLabel} ` : ''}${g})` : def.label;
  });
  return list.join(', ');
}

export const HABITAT_FEATURES: { value: HabitatFeature; label: string; hint?: string }[] = [
  { value: 'hoehlen', label: 'Höhlen', hint: 'Specht- oder Fäulnishöhlen' },
  { value: 'totholz', label: 'Totholz in der Krone' },
  { value: 'spalten', label: 'Spalten / Risse', hint: 'auch Rindentaschen' },
  { value: 'mulm', label: 'Mulmhöhle' },
  { value: 'pilzkonsolen', label: 'Pilzkonsolen' },
  { value: 'nisthilfe', label: 'Nisthilfe', hint: 'Nistkasten, Fledermauskasten' },
];

export const HABITAT_VALUES = HABITAT_FEATURES.map((h) => h.value);

/** Bekannte Habitatmerkmale in Listenreihenfolge. */
export const habitatList = (h: readonly string[] | null | undefined) => HABITAT_FEATURES.filter((f) => h?.includes(f.value));

export const formatHabitat = (h: readonly string[] | null | undefined) => habitatList(h).map((f) => f.label).join(', ');

export type StatusDef = { label: string; hint: string; color: string; soft: string; icon: string; open: boolean };

/**
 * Bestimmungsstatus. `open` = Bestimmung noch offen (Filter „Bestimmung offen“).
 * Der gespeicherte Wert 'verdacht' bleibt, angezeigt wird „Vermutet“.
 */
export const STATUS: Record<DeterminationStatus, StatusDef> = {
  unbestimmt: { label: 'Unbestimmt', hint: 'noch nicht bestimmt', color: colors.textMuted, soft: colors.surfaceAlt, icon: 'help-circle-outline', open: true },
  verdacht: { label: 'Vermutet', hint: 'Sorte vermutet, nicht gesichert', color: colors.warn, soft: colors.warnSoft, icon: 'magnify', open: true },
  gesichert: { label: 'Gesichert', hint: 'Sorte sicher bestimmt', color: colors.primary, soft: colors.primarySoft, icon: 'check-decagram', open: false },
  nicht_bestimmbar: { label: 'Nicht bestimmbar', hint: 'z. B. Lokalsorte ohne Referenz', color: colors.info, soft: colors.infoSoft, icon: 'close-circle-outline', open: false },
  saemling: { label: 'Sämling', hint: 'keine Sorte (Zufallssämling)', color: colors.info, soft: colors.infoSoft, icon: 'seed-outline', open: false },
  unterlage: { label: 'Unterlage durchgewachsen', hint: 'Edelsorte verloren, Unterlage ausgetrieben', color: colors.info, soft: colors.infoSoft, icon: 'source-fork', open: false },
};

/** Reihenfolge der Status-Zähler auf öffentlichen Seiten (gesichert zuerst). */
export const PUBLIC_STATUS_ORDER: DeterminationStatus[] = ['gesichert', 'verdacht', 'nicht_bestimmbar', 'saemling', 'unterlage', 'unbestimmt'];

/** Reihenfolge in Auswahllisten und Legenden. */
export const STATUS_ORDER: DeterminationStatus[] = ['unbestimmt', 'verdacht', 'gesichert', 'nicht_bestimmbar', 'saemling', 'unterlage'];

/**
 * Rangfolge für den „schlechtesten“ Status eines Mehrsortenbaums (Index = Rang).
 * Offene Bestimmungen zuerst, gesichert zuletzt.
 */
export const STATUS_RANK: DeterminationStatus[] = ['unbestimmt', 'verdacht', 'nicht_bestimmbar', 'unterlage', 'saemling', 'gesichert'];

export const statusFromRank = (rank: number | null | undefined): DeterminationStatus | null =>
  rank == null ? null : (STATUS_RANK[rank] ?? 'unbestimmt');

/** SQL-Ausdruck (SQLite und Postgres) für den Rang eines Status-Felds. Unbekannte Werte zählen als unbestimmt. */
export const statusRankSql = (column: string) =>
  `CASE ${column} ${STATUS_RANK.map((s, i) => `WHEN '${s}' THEN ${i}`).join(' ')} ELSE 0 END`;

/** Status-Definition mit Rückfall für unbekannte Werte (z. B. von neueren Versionen). */
export const statusDef = (s: string | null | undefined): StatusDef => STATUS[s as DeterminationStatus] ?? STATUS.unbestimmt;

export const isOpenStatus = (s: string | null | undefined) => s == null || statusDef(s).open;

/** Zähler je Status (alle 0). */
export const emptyStatusCounts = (): Record<DeterminationStatus, number> =>
  Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<DeterminationStatus, number>;

/** „Schlechtester“ Status mehrerer Sorten eines Baums (für die Farbe der Baumnummer). */
export function worstStatusOf(statuses: readonly (string | null | undefined)[]): DeterminationStatus | null {
  if (!statuses.length) return null;
  const rank = (s: string | null | undefined) => Math.max(0, STATUS_RANK.indexOf(s as DeterminationStatus));
  return STATUS_RANK[Math.min(...statuses.map(rank))];
}

export type LogTypeDef = { value: LogType; label: string; short: string; icon: string; isCut?: boolean; quick?: boolean };

export const LOG_TYPES: LogTypeDef[] = [
  { value: 'erziehungsschnitt', label: 'Erziehungsschnitt', short: 'Erziehung', icon: 'content-cut', isCut: true, quick: true },
  { value: 'erhaltungsschnitt', label: 'Erhaltungsschnitt', short: 'Erhaltung', icon: 'saw-blade', isCut: true, quick: true },
  { value: 'mistel', label: 'Mistelentfernung', short: 'Misteln', icon: 'sprout-outline', quick: true },
  { value: 'wuehlmaus', label: 'Wühlmausschutz', short: 'Wühlmaus', icon: 'rodent', quick: true },
  { value: 'verjuengungsschnitt', label: 'Verjüngungsschnitt', short: 'Verjüngung', icon: 'tree-outline', isCut: true },
  { value: 'pflanzschnitt', label: 'Pflanzschnitt', short: 'Pflanzschnitt', icon: 'scissors-cutting', isCut: true },
  { value: 'sommerschnitt', label: 'Sommerschnitt', short: 'Sommerschnitt', icon: 'white-balance-sunny', isCut: true },
  { value: 'altbaumpflege', label: 'Altbaumpflege / Totholzschnitt', short: 'Altbaum', icon: 'tree', isCut: true },
  { value: 'stammschutz', label: 'Stammschutz / Weißanstrich', short: 'Stammschutz', icon: 'shield-outline' },
  { value: 'verbissschutz', label: 'Verbissschutz / Weidetierschutz', short: 'Verbiss', icon: 'fence' },
  { value: 'bindung', label: 'Pfahl / Bindung kontrolliert', short: 'Bindung', icon: 'link-variant' },
  { value: 'baumscheibe', label: 'Baumscheibe / Mulchen / Mähen', short: 'Baumscheibe', icon: 'grass' },
  { value: 'pflanzenschutz', label: 'Pflanzenschutz / Behandlung', short: 'Pflanzenschutz', icon: 'spray' },
  { value: 'kontrolle', label: 'Kontrolle / Begehung', short: 'Kontrolle', icon: 'eye-outline' },
  { value: 'pflanzung', label: 'Pflanzung', short: 'Pflanzung', icon: 'shovel' },
  { value: 'veredelung', label: 'Veredelung', short: 'Veredelung', icon: 'source-branch' },
  { value: 'duengung', label: 'Düngung', short: 'Düngung', icon: 'leaf' },
  { value: 'bewaesserung', label: 'Bewässerung', short: 'Wasser', icon: 'watering-can-outline' },
  { value: 'ertrag', label: 'Ernte / Ertrag / Behang', short: 'Ernte', icon: 'basket-outline' },
  { value: 'befund', label: 'Befund (Krankheit / Schaden)', short: 'Befund', icon: 'stethoscope' },
  { value: 'abgang', label: 'Abgang (abgestorben / gefällt)', short: 'Abgang', icon: 'grave-stone' },
  { value: 'nachpflanzung', label: 'Nachpflanzung', short: 'Nachpflanzung', icon: 'sprout' },
  { value: 'sonstiges', label: 'Sonstiges', short: 'Sonstiges', icon: 'note-text-outline' },
];

export const LOG_TYPE_VALUES = LOG_TYPES.map((l) => l.value);

export const logTypeDef = (t: LogType) => LOG_TYPES.find((l) => l.value === t) ?? LOG_TYPES[LOG_TYPES.length - 1];

export const CUT_TYPES: LogType[] = LOG_TYPES.filter((l) => l.isCut).map((l) => l.value);

/** Behangsbonitur 0–5. */
export const BONITUR: { value: number; label: string }[] = [
  { value: 0, label: 'kein Behang' },
  { value: 1, label: 'sehr gering' },
  { value: 2, label: 'gering' },
  { value: 3, label: 'mittel' },
  { value: 4, label: 'gut' },
  { value: 5, label: 'Vollbehang' },
];

export type PhotoKindDef = { value: PhotoKind; label: string; icon: string; determination?: boolean; hint?: string };

/**
 * Fotoarten. `determination` = Bestimmungsfoto (Frucht ganz, Schnitte, Kelch,
 * Stiel, Blüte, Blatt, Habitus) – eigene Gruppe in der Fotoansicht und am Sortenblatt.
 */
export const PHOTO_KINDS: PhotoKindDef[] = [
  { value: 'allgemein', label: 'Allgemein', icon: 'image-outline' },
  { value: 'vorher', label: 'Vor Schnitt', icon: 'arrow-left-bold-box-outline' },
  { value: 'nachher', label: 'Nach Schnitt', icon: 'arrow-right-bold-box-outline' },
  { value: 'frucht', label: 'Frucht ganz', icon: 'food-apple-outline', determination: true, hint: 'von der Seite, mit Maßstab' },
  { value: 'laengsschnitt', label: 'Längsschnitt', icon: 'knife', determination: true, hint: 'durch Stiel und Kelch: Kerngehäuse, Kelchröhre' },
  { value: 'querschnitt', label: 'Querschnitt', icon: 'circle-slice-4', determination: true, hint: 'Kerngehäuse offen/geschlossen' },
  { value: 'kelch', label: 'Kelch', icon: 'flower-outline', determination: true, hint: 'Kelchgrube von oben' },
  { value: 'stiel', label: 'Stiel', icon: 'source-commit', determination: true, hint: 'Stielgrube von unten' },
  { value: 'bluete', label: 'Blüte', icon: 'flower', determination: true },
  { value: 'blatt', label: 'Blatt', icon: 'leaf-maple', determination: true },
  { value: 'habitus', label: 'Habitus', icon: 'tree', determination: true, hint: 'ganzer Baum' },
  { value: 'schaden', label: 'Schaden', icon: 'alert-outline' },
];

export const PHOTO_KIND_VALUES = PHOTO_KINDS.map((p) => p.value);

/** Bestimmungsfotos in Anzeigereihenfolge. */
export const DETERMINATION_PHOTO_KINDS = PHOTO_KINDS.filter((p) => p.determination);

export const isDeterminationPhotoKind = (k: string | null | undefined) => !!PHOTO_KINDS.find((p) => p.value === k)?.determination;

/** Fotoarten, die Clients mit Datenstand < 3 nicht kennen (sie sehen sie als „Frucht“). */
export const PHOTO_KINDS_V3: readonly PhotoKind[] = ['laengsschnitt', 'querschnitt', 'bluete', 'blatt', 'habitus'];

export const photoKindLabel = (k: PhotoKind | string) => PHOTO_KINDS.find((p) => p.value === k)?.label ?? 'Foto';

/** Gruppen für Filter/Gruppierung in der Fotoansicht. */
export const PHOTO_GROUPS: { value: 'pflege' | 'bestimmung' | 'schaden'; label: string; kinds: PhotoKind[] }[] = [
  { value: 'pflege', label: 'Allgemein & Schnitt', kinds: ['allgemein', 'vorher', 'nachher'] },
  { value: 'bestimmung', label: 'Bestimmung', kinds: DETERMINATION_PHOTO_KINDS.map((p) => p.value) },
  { value: 'schaden', label: 'Schäden', kinds: ['schaden'] },
];

// ───────────────────────── Bestimmung ─────────────────────────

export const DETERMINATION_METHODS: { value: DeterminationMethod; label: string; hint?: string }[] = [
  { value: 'vor_ort', label: 'Vor Ort am Baum' },
  { value: 'belegfruechte', label: 'Belegfrüchte', hint: 'z. B. an Pomologin/Pomologen gesendet' },
  { value: 'ausstellung', label: 'Ausstellung / Bestimmungstag' },
  { value: 'gentest', label: 'Gentest (SSR)' },
  { value: 'literatur', label: 'Literatur / Vergleich' },
  { value: 'sonstiges', label: 'Sonstiges' },
];

export const DETERMINATION_METHOD_VALUES = DETERMINATION_METHODS.map((m) => m.value);

export const determinationMethodLabel = (m: string | null | undefined) => DETERMINATION_METHODS.find((x) => x.value === m)?.label ?? '–';

// ───────────────────────── Ernte ─────────────────────────

/**
 * Einheiten für Erntemengen mit Umrechnung in kg (Richtwerte für die
 * Auswertung): Obstkiste ca. 15 kg, Sack 25 kg, Zentner 50 kg, 1 l Saft aus
 * ca. 1,5 kg Äpfeln (Saftausbeute rund 65–70 %).
 */
export const HARVEST_UNITS: { value: HarvestUnit; label: string; short: string; kg: number; hint: string }[] = [
  { value: 'kg', label: 'Kilogramm', short: 'kg', kg: 1, hint: '' },
  { value: 'kiste', label: 'Kisten', short: 'Kisten', kg: 15, hint: 'Obstkiste ≈ 15 kg' },
  { value: 'sack', label: 'Säcke', short: 'Säcke', kg: 25, hint: 'Sack ≈ 25 kg' },
  { value: 'zentner', label: 'Zentner', short: 'Ztr.', kg: 50, hint: '1 Zentner = 50 kg' },
  { value: 'l_saft', label: 'Liter Saft', short: 'l Saft', kg: 1.5, hint: '1 l Saft ≈ 1,5 kg Obst' },
];

export const HARVEST_UNIT_VALUES = HARVEST_UNITS.map((u) => u.value);

export const harvestUnitDef = (u: string | null | undefined) => HARVEST_UNITS.find((x) => x.value === u) ?? HARVEST_UNITS[0];

/** Menge in kg umrechnen (auf 0,1 kg gerundet); null ohne Menge. */
export function harvestToKg(amount: number | null | undefined, unit: string | null | undefined): number | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  return Math.round(amount * harvestUnitDef(unit).kg * 10) / 10;
}

const deNum = (n: number) => (Math.round(n * 10) / 10).toLocaleString('de-DE');

/**
 * Anzeige einer Erntemenge: „3 Kisten (≈ 45 kg)“ bzw. „12,5 kg“. Passt die
 * gespeicherte Menge nicht mehr zu kg (z. B. von einer älteren App geändert),
 * gilt kg.
 */
export function formatHarvest(log: { kg: number | null; amount?: number | null; unit?: string | null }): string {
  const { kg, amount, unit } = log;
  if (amount != null && unit && unit !== 'kg') {
    const conv = harvestToKg(amount, unit);
    if (kg == null || (conv != null && Math.abs(conv - kg) < 0.05)) return `${deNum(amount)} ${harvestUnitDef(unit).short} (≈ ${deNum(conv ?? 0)} kg)`;
  }
  return kg != null ? `${deNum(kg)} kg` : '';
}

// ───────────────────────── Blüte & Befruchtung ─────────────────────────

/** Blütezeiten; `rank` 0–4 (Abstand ≤ 1 gilt als „ähnliche Blütezeit“). */
export const BLOOM_TIMES: { value: BloomTime; label: string; rank: number }[] = [
  { value: 'frueh', label: 'früh', rank: 0 },
  { value: 'frueh_mittel', label: 'früh–mittel', rank: 1 },
  { value: 'mittel', label: 'mittel', rank: 2 },
  { value: 'mittel_spaet', label: 'mittel–spät', rank: 3 },
  { value: 'spaet', label: 'spät', rank: 4 },
];

export const BLOOM_VALUES = BLOOM_TIMES.map((b) => b.value);

export const bloomLabel = (b: string | null | undefined) => BLOOM_TIMES.find((x) => x.value === b)?.label ?? '–';

export const PLOIDY: { value: number; label: string; hint: string }[] = [
  { value: 2, label: 'diploid', hint: 'guter bis normaler Pollenspender' },
  { value: 3, label: 'triploid', hint: 'schlechter Pollen – kein Befruchter, braucht selbst zwei diploide Befruchter' },
];

export const ploidyLabel = (p: number | null | undefined) => PLOIDY.find((x) => x.value === p)?.label ?? '–';

/**
 * Grundeinstellung der Sichtbarkeit, wenn auf keiner Ebene etwas eingestellt
 * ist. Standard ist privat: `listed` ist aus.
 */
export const DEFAULT_VISIBILITY: PublicVisibility = {
  listed: false,
  variety: true,
  taste: true,
  ripening: true,
  sponsorship: false,
  plantingYear: true,
  position: 'approx',
  photos: false,
  yields: false,
  selfPick: true,
};

export type VisibilityFlag = Exclude<keyof PublicVisibility, 'position' | 'listed'>;

/** Beschriftung der einzelnen Schalter (ohne Hauptschalter und Position). */
export const VISIBILITY_LABELS: Record<VisibilityFlag, string> = {
  variety: 'Sorte(n) & Bestimmungsstatus',
  taste: 'Geschmack & Verwendung',
  ripening: 'Pflück- und Genussreife',
  sponsorship: 'Patenschafts-Info',
  plantingYear: 'Pflanzjahr, Stammform & Baummaße',
  photos: 'Fotos',
  yields: 'Ertragsdaten in Statistiken',
  selfPick: 'Hinweis „Selbstpflücken erlaubt“ & Selbstpflück-Karte',
};

export const VISIBILITY_FLAGS = Object.keys(VISIBILITY_LABELS) as VisibilityFlag[];

export const LISTED_LABEL = 'Öffentlich sichtbar (Infoseite & Profil)';

export const POSITION_OPTIONS: { value: PositionVisibility; label: string; hint: string }[] = [
  { value: 'exact', label: 'Exakt', hint: 'genaue Position auf der Karte' },
  { value: 'approx', label: 'Ungefähr', hint: 'Flächenmittelpunkt bzw. auf ca. 1 km gerundet' },
  { value: 'hidden', label: 'Gar nicht', hint: 'keine Position öffentlich' },
];

export const SELF_PICK_TREE_OPTIONS: { value: 'inherit' | 'yes' | 'no'; label: string }[] = [
  { value: 'inherit', label: 'Wie Fläche' },
  { value: 'yes', label: 'Erlaubt' },
  { value: 'no', label: 'Nicht erlaubt' },
];

export const SELF_PICK_LABEL = 'Obst darf kostenlos gepflückt werden';

export const MEADOW_COLORS = ['#F2C14E', '#4FC3F7', '#FF8A65', '#BA68C8', '#AED581', '#F06292'];

export const SHARE_ROLES: { value: 'read' | 'edit'; label: string; hint: string }[] = [
  { value: 'read', label: 'Lesen', hint: 'darf alles ansehen, aber nichts ändern' },
  { value: 'edit', label: 'Bearbeiten', hint: 'darf Einträge, Sorten, Fotos und Profil bearbeiten' },
];

export const ROLE_LABELS: Record<'owner' | 'edit' | 'read', string> = { owner: 'Eigentümer', edit: 'Bearbeiten', read: 'Lesen' };
