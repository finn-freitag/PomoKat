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

/**
 * Stammform (Stammhöhe). 'spindel' und 'spalier' sind Kronen- bzw.
 * Erziehungsformen und nur noch als Altwert gültig (ältere Apps); sie werden
 * in `crown_form` überführt.
 */
export type StemForm = 'hochstamm' | 'halbstamm' | 'viertelstamm' | 'busch' | 'spindel' | 'spalier' | 'sonstige';

/** Kronen- bzw. Erziehungsform (unabhängig von der Stammhöhe). */
export type CrownForm =
  | 'pyramidenkrone'
  | 'oeschberg_palmer'
  | 'hohlkrone'
  | 'naturkrone'
  | 'spindel'
  | 'spalier'
  | 'saeule'
  | 'verwildert'
  | 'sonstige';

/**
 * Obstart. Bestehende Daten ohne Angabe gelten als Apfel. Unbekannte Werte
 * (neuere Versionen) werden über `speciesDef` als „Sonstige“ angezeigt.
 */
export type Species =
  | 'apfel'
  | 'birne'
  | 'suesskirsche'
  | 'sauerkirsche'
  | 'zwetschge'
  | 'mirabelle'
  | 'quitte'
  | 'walnuss'
  | 'speierling'
  | 'sonstige';

/** Zustand bzw. Abgang eines Baums. Abgegangene Bäume (abgestorben, gefällt) bleiben mit Historie erhalten. */
export type TreeStatus = 'lebend' | 'abgaengig' | 'abgestorben' | 'gefaellt';

/** Vitalität (vereinfacht nach Roloff): 1 = vital … 4 = stark geschädigt / absterbend. */
export type Vitality = 1 | 2 | 3 | 4;

/** Pflegezustand. */
export type CareState = 'gepflegt' | 'pflegerueckstand' | 'verwildert';

/** Schäden und Krankheiten (Mehrfachauswahl, je mit Schweregrad 1–3). */
export type DamageType =
  | 'schorf'
  | 'mehltau'
  | 'obstbaumkrebs'
  | 'feuerbrand'
  | 'mistel'
  | 'wuehlmaus'
  | 'rindenschaden'
  | 'stammfaeule'
  | 'pilzbefall'
  | 'blutlaus'
  | 'gespinstmotte'
  | 'sonstiges';

/** Schadensbefund: Schadensart → Schweregrad bzw. Befallsgrad (1 = gering, 2 = mittel, 3 = stark). */
export type Damages = Partial<Record<DamageType, number>>;

/** Habitatmerkmale (Naturschutz). */
export type HabitatFeature = 'hoehlen' | 'totholz' | 'spalten' | 'nisthilfe' | 'mulm' | 'pilzkonsolen';

/**
 * Bestimmungsstatus. Der gespeicherte Wert 'verdacht' bleibt aus
 * Kompatibilitätsgründen erhalten und wird als „vermutet“ angezeigt.
 */
export type DeterminationStatus = 'unbestimmt' | 'verdacht' | 'gesichert' | 'nicht_bestimmbar' | 'saemling' | 'unterlage';

export type LogType =
  | 'erziehungsschnitt'
  | 'erhaltungsschnitt'
  | 'verjuengungsschnitt'
  | 'pflanzschnitt'
  | 'sommerschnitt'
  | 'altbaumpflege'
  | 'mistel'
  | 'wuehlmaus'
  | 'pflanzung'
  | 'veredelung'
  | 'stammschutz'
  | 'duengung'
  | 'baumscheibe'
  | 'verbissschutz'
  | 'bindung'
  | 'pflanzenschutz'
  | 'bewaesserung'
  | 'kontrolle'
  | 'ertrag'
  | 'befund'
  | 'abgang'
  | 'nachpflanzung'
  | 'sonstiges';

/**
 * Fotoart. Die Bestimmungsfotos (frucht … habitus) dienen der Sortenbestimmung;
 * laengsschnitt … habitus gibt es ab Datenstand 3 (ältere Apps sehen sie als „Frucht“).
 */
export type PhotoKind =
  | 'allgemein'
  | 'vorher'
  | 'nachher'
  | 'frucht'
  | 'laengsschnitt'
  | 'querschnitt'
  | 'kelch'
  | 'stiel'
  | 'bluete'
  | 'blatt'
  | 'habitus'
  | 'schaden';

/** Methode bzw. Anlass einer Bestimmung. */
export type DeterminationMethod = 'vor_ort' | 'belegfruechte' | 'ausstellung' | 'gentest' | 'literatur' | 'sonstiges';

/** Einheit einer Erntemenge (wird für die Auswertung in kg umgerechnet). */
export type HarvestUnit = 'kg' | 'kiste' | 'sack' | 'zentner' | 'l_saft';

/** Blütezeit (Apfel nach Befruchtertabellen; Zwischenstufen für „früh–mittel“ bzw. „mittel–spät“). */
export type BloomTime = 'frueh' | 'frueh_mittel' | 'mittel' | 'mittel_spaet' | 'spaet';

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
  self_pick: number; // 1 = Obst darf kostenlos gepflückt werden (Standard 0)
  // Förder- und Flächenangaben (privat, nie öffentlich; Datenstand 3)
  parcel: string | null; // Gemarkung / Flur / Flurstück
  funding_program: string | null; // Förderprogramm, z. B. VNP, FAKT, Vertragsnaturschutz
  contract_number: string | null; // Vertrags- bzw. Antragsnummer
  managed_since: string | null; // Bewirtschaftung seit (ISO-Datum oder Jahr)
};

export type Tree = SyncFields & {
  short_id: string;
  meadow_id: string | null;
  label: string | null; // z. B. Baumnummer auf der Fläche
  lat: number | null;
  lng: number | null;
  position_source: 'gps' | 'manual' | null;
  gps_accuracy: number | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  crown_form: CrownForm | null;
  rootstock: string | null;
  notes: string | null;
  sponsorship: string | null; // Patenschaft
  visibility: VisibilityOverride; // null = Einstellungen der Fläche erben
  self_pick: number | null; // null = von der Fläche erben, 1 = erlaubt, 0 = nicht erlaubt
  species: Species; // Obstart (Standard 'apfel')
  tree_status: TreeStatus; // Standard 'lebend'
  status_date: string | null; // Datum des Abgangs bzw. der Zustandsänderung
  vitality: Vitality | null;
  care_state: CareState | null;
  trunk_circumference_cm: number | null; // Stammumfang in 1 m Höhe
  trunk_height_cm: number | null; // Stammhöhe bis zum Kronenansatz
  tree_height_m: number | null;
  crown_diameter_m: number | null;
  measured_at: string | null; // Datum der Messung
  planting_year_estimated: number; // 1 = Pflanzjahr nur geschätzt (z. B. aus dem Stammumfang)
  damages: Damages | null;
  habitat: HabitatFeature[] | null;
};

export type Variety = SyncFields & {
  name: string;
  synonyms: string | null;
  ripening_month: number | null; // Pflückreife 1–12
  eating_ripeness: string | null; // Genussreife
  taste: string | null;
  usage: string | null;
  species: Species; // Obstart (Standard 'apfel')
  notes: string | null; // z. B. Inhaltsstoffe, Sammelname, Kirschwoche
  bloom: BloomTime | null; // Blütezeit (Datenstand 3)
  ploidy: number | null; // 2 = diploid, 3 = triploid (kein Befruchter)
  is_custom: number; // 0 = mitgelieferte Liste, 1 = eigene
};

export type Graft = SyncFields & {
  tree_id: string;
  variety_id: string | null;
  working_name: string | null; // Arbeitsname bei unbestimmten Sorten, z. B. "Roter vom Bachufer"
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
  kg: number | null; // Menge in kg (bei anderer Einheit umgerechnet – Grundlage der Auswertung)
  amount: number | null; // eingegebene Menge in `unit` (Datenstand 3)
  unit: HarvestUnit | null;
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

/**
 * Eine Bestimmung (Bestimmungshistorie je Sorte am Baum). Der aktuelle Stand
 * (grafts.status/determined_*) ergibt sich aus der maßgeblichen Bestimmung
 * (siehe currentDetermination). Datenstand 3.
 */
export type Determination = SyncFields & {
  tree_id: string;
  graft_id: string;
  date: string;
  determined_by: string | null;
  status: DeterminationStatus;
  variety_id: string | null; // Ergebnis (bestimmte bzw. vermutete Sorte)
  method: DeterminationMethod | null;
  sample_count: number | null; // Anzahl Belegfrüchte
  notes: string | null; // Begründung, z. B. „Belegfrüchte an X gesendet“
};

/** Geplante Maßnahme für einen Baum oder eine ganze Fläche (Datenstand 3). */
export type CareTask = SyncFields & {
  tree_id: string | null;
  meadow_id: string | null;
  type: LogType;
  due: string; // fällig am (ISO-Datum)
  notes: string | null;
  done_at: string | null; // erledigt am (dann gibt es normale Einträge)
  done_log_id: string | null; // Eintrag, der beim Erledigen entstand (Baum-Aufgaben)
};

/** Konto-Ebene der Sichtbarkeit und Profilseite. */
export type ProfileMode = 'public' | 'hidden';
