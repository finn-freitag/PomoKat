import { colors } from './theme';
import type { DeterminationStatus, LogType, PhotoKind, PositionVisibility, PublicVisibility, StemForm } from './types';

/**
 * Fachliche Konstanten für App und Web. Icon-Namen stammen aus den
 * „Material Design Icons“ (App: MaterialCommunityIcons, Web: @mdi/js).
 */

export const STEM_FORMS: { value: StemForm; label: string; hint: string }[] = [
  { value: 'hochstamm', label: 'Hochstamm', hint: 'Stamm ≥ 1,60 m' },
  { value: 'halbstamm', label: 'Halbstamm', hint: '1,00–1,60 m' },
  { value: 'viertelstamm', label: 'Viertelstamm', hint: '0,60–1,00 m' },
  { value: 'busch', label: 'Busch', hint: '0,40–0,60 m' },
  { value: 'spindel', label: 'Spindel', hint: 'schwach wachsend' },
  { value: 'spalier', label: 'Spalier', hint: 'an Wand/Gerüst' },
  { value: 'sonstige', label: 'Sonstige', hint: '' },
];

export const stemFormLabel = (s: StemForm | null | undefined) => STEM_FORMS.find((f) => f.value === s)?.label ?? '–';

/** Gängige Apfel-Unterlagen als Schnellauswahl (Freitext bleibt möglich). */
export const ROOTSTOCKS = ['Sämling', 'Bittenfelder', 'MM 111', 'MM 106', 'M 25', 'M 7', 'M 26', 'M 9', 'Unbekannt'];

export const STATUS: Record<DeterminationStatus, { label: string; color: string; soft: string; icon: string }> = {
  unbestimmt: { label: 'Unbestimmt', color: colors.textMuted, soft: colors.surfaceAlt, icon: 'help-circle-outline' },
  verdacht: { label: 'Verdacht', color: colors.warn, soft: colors.warnSoft, icon: 'magnify' },
  gesichert: { label: 'Gesichert', color: colors.primary, soft: colors.primarySoft, icon: 'check-decagram' },
};

export const STATUS_ORDER: DeterminationStatus[] = ['unbestimmt', 'verdacht', 'gesichert'];

export type LogTypeDef = { value: LogType; label: string; short: string; icon: string; isCut?: boolean; quick?: boolean };

export const LOG_TYPES: LogTypeDef[] = [
  { value: 'erziehungsschnitt', label: 'Erziehungsschnitt', short: 'Erziehung', icon: 'content-cut', isCut: true, quick: true },
  { value: 'erhaltungsschnitt', label: 'Erhaltungsschnitt', short: 'Erhaltung', icon: 'saw-blade', isCut: true, quick: true },
  { value: 'mistel', label: 'Mistelentfernung', short: 'Misteln', icon: 'sprout-outline', quick: true },
  { value: 'wuehlmaus', label: 'Wühlmausschutz', short: 'Wühlmaus', icon: 'rodent', quick: true },
  { value: 'verjuengungsschnitt', label: 'Verjüngungsschnitt', short: 'Verjüngung', icon: 'tree-outline', isCut: true },
  { value: 'stammschutz', label: 'Stammschutz / Weißanstrich', short: 'Stammschutz', icon: 'shield-outline' },
  { value: 'kontrolle', label: 'Kontrolle / Begehung', short: 'Kontrolle', icon: 'eye-outline' },
  { value: 'pflanzung', label: 'Pflanzung', short: 'Pflanzung', icon: 'shovel' },
  { value: 'veredelung', label: 'Veredelung', short: 'Veredelung', icon: 'source-branch' },
  { value: 'duengung', label: 'Düngung / Mulchen', short: 'Düngung', icon: 'leaf' },
  { value: 'bewaesserung', label: 'Bewässerung', short: 'Wasser', icon: 'watering-can-outline' },
  { value: 'ertrag', label: 'Ertrag / Behang', short: 'Ertrag', icon: 'basket-outline' },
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

export const PHOTO_KINDS: { value: PhotoKind; label: string; icon: string }[] = [
  { value: 'allgemein', label: 'Allgemein', icon: 'image-outline' },
  { value: 'vorher', label: 'Vor Schnitt', icon: 'arrow-left-bold-box-outline' },
  { value: 'nachher', label: 'Nach Schnitt', icon: 'arrow-right-bold-box-outline' },
  { value: 'frucht', label: 'Frucht', icon: 'food-apple-outline' },
  { value: 'kelch', label: 'Kelch', icon: 'flower-outline' },
  { value: 'stiel', label: 'Stiel', icon: 'source-commit' },
  { value: 'schaden', label: 'Schaden', icon: 'alert-outline' },
];

export const PHOTO_KIND_VALUES = PHOTO_KINDS.map((p) => p.value);

export const photoKindLabel = (k: PhotoKind) => PHOTO_KINDS.find((p) => p.value === k)?.label ?? k;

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
  plantingYear: 'Pflanzjahr & Stammform',
  photos: 'Fotos',
  yields: 'Ertragsdaten in Statistiken',
  selfPick: 'Hinweis „Selbstpflücken erlaubt“',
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

export const SELF_PICK_LABEL = 'Äpfel dürfen kostenlos gepflückt werden';

export const MEADOW_COLORS = ['#F2C14E', '#4FC3F7', '#FF8A65', '#BA68C8', '#AED581', '#F06292'];

export const SHARE_ROLES: { value: 'read' | 'edit'; label: string; hint: string }[] = [
  { value: 'read', label: 'Lesen', hint: 'darf alles ansehen, aber nichts ändern' },
  { value: 'edit', label: 'Bearbeiten', hint: 'darf Einträge, Sorten, Fotos und Profil bearbeiten' },
];

export const ROLE_LABELS: Record<'owner' | 'edit' | 'read', string> = { owner: 'Eigentümer', edit: 'Bearbeiten', read: 'Lesen' };
