import type { LatLng } from '@/lib/geo';

/**
 * Alle Tabellen tragen created_at/updated_at/deleted_at (Soft-Delete) und
 * UUIDs als Primärschlüssel. Das ist die Grundlage für die spätere
 * Cloud-Synchronisation (last-write-wins pro Datensatz).
 */
export type SyncFields = {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type StemForm = 'hochstamm' | 'halbstamm' | 'viertelstamm' | 'busch' | 'spindel' | 'spalier' | 'sonstige';

export type DeterminationStatus = 'unbestimmt' | 'verdacht' | 'gesichert';

export type LogType =
  | 'erziehungsschnitt'
  | 'erhaltungsschnitt'
  | 'verjuengungsschnitt'
  | 'mistel'
  | 'wuehlmaus'
  | 'pflanzung'
  | 'veredelung'
  | 'stammschutz'
  | 'duengung'
  | 'bewaesserung'
  | 'kontrolle'
  | 'ertrag'
  | 'sonstiges';

export type PhotoKind = 'allgemein' | 'vorher' | 'nachher' | 'frucht' | 'kelch' | 'stiel' | 'schaden';

/** Was auf der öffentlichen QR-Infoseite sichtbar sein darf (Cloud-Feature, lokal schon gepflegt). */
export type PublicVisibility = {
  variety: boolean;
  taste: boolean;
  ripening: boolean;
  sponsorship: boolean;
  plantingYear: boolean;
};

export type Meadow = SyncFields & {
  name: string;
  notes: string | null;
  owner_info: string | null; // privat – nie öffentlich
  polygon: LatLng[];
  color: string;
  visibility: PublicVisibility;
};

export type Tree = SyncFields & {
  short_id: string;
  meadow_id: string | null;
  label: string | null; // z. B. Baumnummer auf der Wiese
  lat: number | null;
  lng: number | null;
  position_source: 'gps' | 'manual' | null;
  gps_accuracy: number | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  rootstock: string | null;
  notes: string | null;
  sponsorship: string | null; // Patenschaft
  visibility: PublicVisibility | null; // null = Einstellungen der Fläche erben
};

export type Variety = SyncFields & {
  name: string;
  synonyms: string | null;
  ripening_month: number | null; // Pflückreife 1–12
  eating_ripeness: string | null; // Genussreife
  taste: string | null;
  usage: string | null;
  is_custom: number; // 0 = mitgelieferte Liste, 1 = eigene
};

export type Graft = SyncFields & {
  tree_id: string;
  variety_id: string | null;
  working_name: string | null; // Arbeitsname bei unbestimmten Sorten, z. B. "Roter vom Bach"
  graft_year: number | null;
  crown_section: string | null; // z. B. "Südast"
  status: DeterminationStatus;
  determined_at: string | null;
  determined_by: string | null;
  determination_notes: string | null;
  is_main: number; // Hauptsorte / Stammsorte
};

export type GraftWithVariety = Graft & {
  variety_name: string | null;
  ripening_month: number | null;
  taste: string | null;
};

export type CareLog = SyncFields & {
  tree_id: string;
  graft_id: string | null;
  type: LogType;
  date: string;
  bonitur: number | null; // 0–5 Behangsbonitur
  kg: number | null;
  duration_min: number | null;
  notes: string | null;
  author: string | null;
};

export type Photo = SyncFields & {
  tree_id: string;
  graft_id: string | null;
  log_id: string | null;
  kind: PhotoKind;
  uri: string;
  taken_at: string;
  caption: string | null;
  upload_status: 'pending' | 'uploaded' | 'local_only';
};

/** Zusammengefasste Infos für Listen und Karte. */
export type TreeSummary = Tree & {
  meadow_name: string | null;
  varieties: string | null; // kommasepariert
  worst_status: DeterminationStatus | null;
  graft_count: number;
  ripening_months: number[];
  last_cut: string | null;
  last_log: string | null;
  photo_count: number;
};
