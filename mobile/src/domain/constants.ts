import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { colors } from '@/theme';
import type { DeterminationStatus, LogType, PhotoKind, PublicVisibility, StemForm } from './types';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const STEM_FORMS: { value: StemForm; label: string; hint: string }[] = [
  { value: 'hochstamm', label: 'Hochstamm', hint: 'Stamm ≥ 1,60 m' },
  { value: 'halbstamm', label: 'Halbstamm', hint: '1,00–1,60 m' },
  { value: 'viertelstamm', label: 'Viertelstamm', hint: '0,60–1,00 m' },
  { value: 'busch', label: 'Busch', hint: '0,40–0,60 m' },
  { value: 'spindel', label: 'Spindel', hint: 'schwach wachsend' },
  { value: 'spalier', label: 'Spalier', hint: 'an Wand/Gerüst' },
  { value: 'sonstige', label: 'Sonstige', hint: '' },
];

export const stemFormLabel = (s: StemForm | null) => STEM_FORMS.find((f) => f.value === s)?.label ?? '–';

/** Gängige Apfel-Unterlagen als Schnellauswahl (Freitext bleibt möglich). */
export const ROOTSTOCKS = ['Sämling', 'Bittenfelder', 'MM 111', 'MM 106', 'M 25', 'M 7', 'M 26', 'M 9', 'Unbekannt'];

export const STATUS: Record<DeterminationStatus, { label: string; color: string; soft: string; icon: IconName }> = {
  unbestimmt: { label: 'Unbestimmt', color: colors.textMuted, soft: colors.surfaceAlt, icon: 'help-circle-outline' },
  verdacht: { label: 'Verdacht', color: colors.warn, soft: colors.warnSoft, icon: 'magnify' },
  gesichert: { label: 'Gesichert', color: colors.primary, soft: colors.primarySoft, icon: 'check-decagram' },
};

export const STATUS_ORDER: DeterminationStatus[] = ['unbestimmt', 'verdacht', 'gesichert'];

export type LogTypeDef = { value: LogType; label: string; short: string; icon: IconName; isCut?: boolean; quick?: boolean };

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

export const PHOTO_KINDS: { value: PhotoKind; label: string; icon: IconName }[] = [
  { value: 'allgemein', label: 'Allgemein', icon: 'image-outline' },
  { value: 'vorher', label: 'Vor Schnitt', icon: 'arrow-left-bold-box-outline' },
  { value: 'nachher', label: 'Nach Schnitt', icon: 'arrow-right-bold-box-outline' },
  { value: 'frucht', label: 'Frucht', icon: 'food-apple-outline' },
  { value: 'kelch', label: 'Kelch', icon: 'flower-outline' },
  { value: 'stiel', label: 'Stiel', icon: 'source-commit' },
  { value: 'schaden', label: 'Schaden', icon: 'alert-outline' },
];

export const photoKindLabel = (k: PhotoKind) => PHOTO_KINDS.find((p) => p.value === k)?.label ?? k;

export const DEFAULT_VISIBILITY: PublicVisibility = {
  variety: true,
  taste: true,
  ripening: true,
  sponsorship: true,
  plantingYear: true,
};

export const VISIBILITY_LABELS: Record<keyof PublicVisibility, string> = {
  variety: 'Sorte(n) & Bestimmungsstatus',
  taste: 'Geschmack & Verwendung',
  ripening: 'Pflück- und Genussreife',
  sponsorship: 'Patenschafts-Info',
  plantingYear: 'Pflanzjahr & Stammform',
};

export const MEADOW_COLORS = ['#F2C14E', '#4FC3F7', '#FF8A65', '#BA68C8', '#AED581', '#F06292'];
