import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import {
  LOG_TYPES as SHARED_LOG_TYPES,
  PHOTO_KINDS as SHARED_PHOTO_KINDS,
  STATUS as SHARED_STATUS,
  type LogTypeDef as SharedLogTypeDef,
} from '@pomokat/shared';
import type { DeterminationStatus, LogType, PhotoKind } from './types';

/**
 * Fachliche Konstanten kommen aus @pomokat/shared (gleich in App und Web).
 * Hier nur die Icon-Namen für MaterialCommunityIcons typisiert.
 */
export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export {
  BONITUR,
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
  STEM_FORMS,
  stemFormLabel,
  VISIBILITY_FLAGS,
  VISIBILITY_LABELS,
} from '@pomokat/shared';

export type LogTypeDef = Omit<SharedLogTypeDef, 'icon'> & { icon: IconName };

export const LOG_TYPES = SHARED_LOG_TYPES as LogTypeDef[];
export const logTypeDef = (t: LogType): LogTypeDef => LOG_TYPES.find((l) => l.value === t) ?? LOG_TYPES[LOG_TYPES.length - 1];

export const STATUS = SHARED_STATUS as Record<DeterminationStatus, { label: string; color: string; soft: string; icon: IconName }>;

export const PHOTO_KINDS = SHARED_PHOTO_KINDS as { value: PhotoKind; label: string; icon: IconName }[];
export const photoKindLabel = (k: PhotoKind) => PHOTO_KINDS.find((p) => p.value === k)?.label ?? k;
