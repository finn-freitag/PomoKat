import type {
  AccessRole,
  CareLog as SharedCareLog,
  DeterminationStatus,
  Graft as SharedGraft,
  Meadow as SharedMeadow,
  Photo as SharedPhoto,
  Tree as SharedTree,
  Variety as SharedVariety,
} from '@pomokat/shared';

/**
 * Fachtypen kommen aus @pomokat/shared. Hier ergänzt um die lokalen
 * Sync- und Freigabe-Spalten der App-Datenbank (Schema v2).
 */
export type {
  AccessRole,
  DeterminationStatus,
  LogType,
  PhotoKind,
  PositionVisibility,
  PublicVisibility,
  StemForm,
  SyncFields,
  VisibilityOverride,
} from '@pomokat/shared';

/** Eigentum/Freigabe: owner_id null = lokal (eigene Daten, noch ohne Konto). */
type Ownership = { owner_id: string | null; owner_name: string | null; role: AccessRole | null };

export type Meadow = SharedMeadow & Ownership;
export type Tree = SharedTree & Ownership;
export type Variety = SharedVariety;
export type Graft = SharedGraft & { user_name: string | null };
export type CareLog = SharedCareLog & { user_name: string | null };

export type Photo = SharedPhoto & {
  uri: string; // lokale Datei ('' = nur in der Cloud)
  upload_status: 'pending' | 'uploaded' | 'local_only';
  remote_file: number; // 1 = Datei liegt in der Cloud
  user_name: string | null;
};

export type GraftWithVariety = Graft & {
  variety_name: string | null;
  ripening_month: number | null;
  taste: string | null;
};

/** Zusammengefasste Infos für Listen und Karte. */
export type TreeSummary = Tree & {
  meadow_name: string | null;
  meadow_self_pick: number | null;
  varieties: string | null; // kommasepariert
  worst_status: DeterminationStatus | null;
  graft_count: number;
  ripening_months: number[];
  last_cut: string | null;
  last_log: string | null;
  photo_count: number;
  pick_allowed: boolean;
};

/** Darf der Nutzer bearbeiten? (lokal/eigen oder Freigabe „Bearbeiten“) */
export const canEdit = (r: { role: AccessRole | null } | null | undefined) => !r || r.role == null || r.role === 'owner' || r.role === 'edit';
export const isOwnerOrLocal = (r: { role: AccessRole | null } | null | undefined) => !r || r.role == null || r.role === 'owner';
