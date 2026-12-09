import type { LatLng } from './geo';

/**
 * Alle Tabellen tragen created_at/updated_at/deleted_at (Soft-Delete) und
 * UUIDs als Primärschlüssel. Das ist die Grundlage für die Synchronisation.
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

/** Öffentliche Position: exakt, nur ungefähr (Flächenmittelpunkt bzw. gerundet) oder gar nicht. */
export type PositionVisibility = 'exact' | 'approx' | 'hidden';

/**
 * Was öffentlich sichtbar sein darf (QR-Infoseite, Profilseite).
 * Wird vererbt: Konto → Fläche → Baum. Fehlende Schlüssel kommen von der
 * übergeordneten Ebene. `listed` ist der Hauptschalter: Ohne ihn ist nichts
 * öffentlich, egal wie die übrigen Schalter stehen. Standard ist privat.
 */
export type PublicVisibility = {
  listed: boolean;
  variety: boolean;
  taste: boolean;
  ripening: boolean;
  sponsorship: boolean;
  plantingYear: boolean;
  position: PositionVisibility;
  photos: boolean;
  yields: boolean;
  selfPick: boolean;
};

/** Gespeicherte Einstellung einer Ebene: null = komplett erben, sonst (Teil-)Überschreibung. */
export type VisibilityOverride = Partial<PublicVisibility> | null;

/** Rolle des aktuellen Nutzers an einem Datensatz (Eigentum oder Freigabe). */
export type AccessRole = 'owner' | 'edit' | 'read';

/** Rolle einer Freigabe. */
export type ShareRole = 'read' | 'edit';

export type Meadow = SyncFields & {
  name: string;
  notes: string | null;
  owner_info: string | null; // privat – nie öffentlich
  polygon: LatLng[];
  color: string;
  visibility: VisibilityOverride;
  self_pick: number; // 1 = Äpfel dürfen kostenlos gepflückt werden (Standard 0)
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
  visibility: VisibilityOverride; // null = Einstellungen der Fläche erben
  self_pick: number | null; // null = von der Fläche erben, 1 = erlaubt, 0 = nicht erlaubt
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

export type CareLog = SyncFields & {
  tree_id: string;
  graft_id: string | null;
  type: LogType;
  date: string;
  bonitur: number | null; // 0–5 Behangsbonitur
  kg: number | null;
  duration_min: number | null;
  notes: string | null;
  author: string | null; // Freitext, z. B. nicht registrierte Helfer beim Sammel-Einsatz
};

export type Photo = SyncFields & {
  tree_id: string;
  graft_id: string | null;
  log_id: string | null;
  kind: PhotoKind;
  taken_at: string;
  caption: string | null;
};

/** Konto-Ebene der Sichtbarkeit und Profilseite. */
export type ProfileMode = 'public' | 'hidden';
