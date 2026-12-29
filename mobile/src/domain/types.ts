import type {
  AccessRole,
  CareLog as SharedCareLog,
  CareTask as SharedCareTask,
  Determination as SharedDetermination,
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
  BloomTime,
  CareState,
  DeterminationMethod,
  HarvestUnit,
  CrownForm,
  Damages,
  DamageType,
  DeterminationStatus,
  HabitatFeature,
  Species,
  TreeStatus,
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
/** owner_id: Konto der eigenen Sorte (null = lokal angelegt oder mitgeliefert). */
export type Variety = SharedVariety & { owner_id?: string | null };
export type Graft = SharedGraft & { user_name: string | null };
export type CareLog = SharedCareLog & { user_name: string | null };
export type Determination = SharedDetermination & { user_name: string | null; variety_name?: string | null };
export type CareTask = SharedCareTask & { user_name: string | null; owner_id: string | null };

/** Geplante Maßnahme mit Anzeige-Infos (Baum bzw. Fläche, Rolle). */
export type TaskWithTarget = CareTask & {
  tree_label: string | null;
  tree_short_id: string | null;
  meadow_name: string | null;
  /** Rolle am Baum bzw. an der Fläche (null = lokal/eigen) */
  role: AccessRole | null;
};

export type Photo = SharedPhoto & {
  uri: string; // lokale Datei ('' = nur in der Cloud)
  upload_status: 'pending' | 'uploaded' | 'local_only';
  remote_file: number; // 1 = Datei liegt in der Cloud
  user_name: string | null;
  /** Wer das Foto hochgeladen hat (null = auf diesem Gerät aufgenommen und noch nicht synchronisiert) */
  created_by: string | null;
};

export type GraftWithVariety = Graft & {
  variety_name: string | null;
  variety_species: string | null;
  variety_notes: string | null;
  ripening_month: number | null;
  taste: string | null;
};

/** Zusammengefasste Infos für Listen und Karte. */
export type TreeSummary = Tree & {
  meadow_name: string | null;
  meadow_self_pick: number | null;
  varieties: string | null; // kommasepariert
  variety_synonyms: string | null; // Synonyme der Sorten (für die Suche)
  worst_status: DeterminationStatus | null;
  graft_count: number;
  ripening_months: number[];
  last_cut: string | null;
  last_log: string | null;
  photo_count: number;
  pick_allowed: boolean;
};

/** Lokal gespeichertes Offline-Kartengebiet (rein lokal, kein Cloud-Sync). */
export type OfflineRegion = {
  id: string;
  name: string;
  source_id: string;
  source_name: string;
  north: number;
  south: number;
  east: number;
  west: number;
  min_zoom: number;
  max_zoom: number;
  tile_count: number;
  cached_count: number;
  bytes: number;
  meadow_id: string | null;
  created_at: string;
  updated_at: string;
};

/** Darf der Nutzer bearbeiten? (lokal/eigen oder Freigabe „Bearbeiten“) */
export const canEdit = (r: { role: AccessRole | null } | null | undefined) => !r || r.role == null || r.role === 'owner' || r.role === 'edit';
export const isOwnerOrLocal = (r: { role: AccessRole | null } | null | undefined) => !r || r.role == null || r.role === 'owner';
