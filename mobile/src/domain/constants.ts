import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import {
  speciesDef as sharedSpeciesDef,
  SPECIES as SHARED_SPECIES,
  type SpeciesDef as SharedSpeciesDef,
  LOG_TYPES as SHARED_LOG_TYPES,
  PHOTO_KINDS as SHARED_PHOTO_KINDS,
  STATUS as SHARED_STATUS,
  type LogTypeDef as SharedLogTypeDef,
  type StatusDef as SharedStatusDef,
} from '@pomokat/shared';
import type { DeterminationStatus, LogType, PhotoKind } from './types';

/**
 * Fachliche Konstanten kommen aus @pomokat/shared (gleich in App und Web).
 * Hier nur die Icon-Namen für MaterialCommunityIcons typisiert.
 */
export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export {
  BLOOM_TIMES,
  bloomLabel,
  DETERMINATION_METHODS,
  DETERMINATION_PHOTO_KINDS,
  determinationMethodLabel,
  formatHarvest,
  HARVEST_UNITS,
  harvestToKg,
  harvestUnitDef,
  PHOTO_GROUPS,
  PLOIDY,
  ploidyLabel,
  BONITUR,
  CARE_STATES,
  careStateLabel,
  DAMAGE_GRADES,
  DAMAGE_TYPES,
  damageEntries,
  formatDamages,
  formatHabitat,
  formatMeasure,
  formatPlantingYear,
  HABITAT_FEATURES,
  habitatList,
  isGoneStatus,
  MEASURE_FIELDS,
  MEASURE_LIMITS,
  notGoneSql,
  rootstocksFor,
  speciesLabel,
  TREE_STATUSES,
  treeStatusDef,
  VITALITY,
  vitalityLabel,
  CROWN_FORMS,
  crownFormLabel,
  CUT_TYPES,
  DEFAULT_VISIBILITY,
  LISTED_LABEL,
  MEADOW_COLORS,
  POSITION_OPTIONS,
  ROLE_LABELS,
  ROOTSTOCKS,
  SELF_PICK_LABEL,
  SELF_PICK_TREE_OPTIONS,
  SHARE_ROLES,
  STATUS_ORDER,
  STATUS_RANK,
  statusFromRank,
  statusRankSql,
  isOpenStatus,
  STEM_FORM_CHOICES,
  STEM_FORMS,
  stemFormLabel,
  VISIBILITY_FLAGS,
  VISIBILITY_LABELS,
} from '@pomokat/shared';

export type LogTypeDef = Omit<SharedLogTypeDef, 'icon'> & { icon: IconName };

export const LOG_TYPES = SHARED_LOG_TYPES as LogTypeDef[];
export const logTypeDef = (t: LogType): LogTypeDef => LOG_TYPES.find((l) => l.value === t) ?? LOG_TYPES[LOG_TYPES.length - 1];

export type StatusDef = Omit<SharedStatusDef, 'icon'> & { icon: IconName };
export const STATUS = SHARED_STATUS as Record<DeterminationStatus, StatusDef>;
/** Status-Definition mit Rückfall für unbekannte Werte (z. B. von neueren Versionen). */
export const statusDef = (s: string | null | undefined): StatusDef => STATUS[s as DeterminationStatus] ?? STATUS.unbestimmt;

export type SpeciesDef = Omit<SharedSpeciesDef, 'icon'> & { icon: IconName };
export const SPECIES = SHARED_SPECIES as SpeciesDef[];
/** Obstart mit Rückfall (fehlend = Apfel, unbekannt = Sonstige). */
export const speciesDef = (s: string | null | undefined): SpeciesDef => sharedSpeciesDef(s) as SpeciesDef;

export const PHOTO_KINDS = SHARED_PHOTO_KINDS as { value: PhotoKind; label: string; icon: IconName; determination?: boolean; hint?: string }[];
export const photoKindLabel = (k: PhotoKind) => PHOTO_KINDS.find((p) => p.value === k)?.label ?? 'Foto';
