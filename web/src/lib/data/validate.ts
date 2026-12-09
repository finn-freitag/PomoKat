import {
  isUuid,
  isValidIsoDate,
  isValidShortId,
  JSON_FIELDS,
  LOG_TYPE_VALUES,
  CARE_STATES,
  CROWN_FORMS,
  DAMAGE_TYPE_VALUES,
  DEFAULT_SPECIES,
  DEFAULT_TREE_STATUS,
  HABITAT_VALUES,
  MEASURE_LIMITS,
  SPECIES_VALUES,
  TREE_STATUS_VALUES,
  VITALITY,
  LEGACY_STEM_CROWN_FORMS,
  BLOOM_VALUES,
  DETERMINATION_METHOD_VALUES,
  HARVEST_UNIT_VALUES,
  META_FIELDS,
  PHOTO_KIND_VALUES,
  harvestToKg,
  sanitizeVisibility,
  STATUS_ORDER,
  STEM_FORMS,
  SYNC_FIELDS,
  type LatLng,
  type SyncTable,
} from '@pomokat/shared';

/**
 * Prüft und normalisiert eingehende Felder (Sync-Push und Web-Formulare).
 * Unbekannte Felder werden verworfen, ungültige Werte führen zu einem Fehler.
 */

export class ValidationError extends Error {}

// Alle Stammformen inkl. Altwerte (ältere Apps senden noch 'spindel'/'spalier')
const STEM = new Set<string>(STEM_FORMS.map((s) => s.value));
const LEGACY_STEM = new Set<string>(LEGACY_STEM_CROWN_FORMS);
const CROWN = new Set<string>(CROWN_FORMS.map((c) => c.value));
const STATUS = new Set<string>(STATUS_ORDER);
const LOGT = new Set<string>(LOG_TYPE_VALUES);
const KINDS = new Set<string>(PHOTO_KIND_VALUES);
const SPECIES = new Set<string>(SPECIES_VALUES);
const TREE_STATUS = new Set<string>(TREE_STATUS_VALUES);
const CARE = new Set<string>(CARE_STATES.map((c) => c.value));
const HABITAT = new Set<string>(HABITAT_VALUES);
const VITALITY_MAX = Math.max(...VITALITY.map((v) => v.value));
const BLOOM = new Set<string>(BLOOM_VALUES);
const METHOD = new Set<string>(DETERMINATION_METHOD_VALUES);
const UNIT = new Set<string>(HARVEST_UNIT_VALUES);

function str(v: unknown, max: number, field: string): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new ValidationError(`${field}: Text erwartet`);
  if (v.length > max) throw new ValidationError(`${field}: zu lang`);
  return v;
}

function reqStr(v: unknown, max: number, field: string): string {
  const s = str(v, max, field);
  if (s == null || !s.trim()) throw new ValidationError(`${field}: darf nicht leer sein`);
  return s;
}

function num(v: unknown, field: string, min = -Infinity, max = Infinity): number | null {
  if (v == null || v === '') return null;
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new ValidationError(`${field}: ungültige Zahl`);
  return n;
}

function int(v: unknown, field: string, min = -2147483648, max = 2147483647): number | null {
  const n = num(v, field, min, max);
  return n == null ? null : Math.round(n);
}

function oneOf(v: unknown, set: Set<string>, field: string): string | null {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !set.has(v)) throw new ValidationError(`${field}: ungültiger Wert`);
  return v;
}

function uuidOrNull(v: unknown, field: string): string | null {
  if (v == null || v === '') return null;
  if (!isUuid(v)) throw new ValidationError(`${field}: ungültige ID`);
  return v.toLowerCase();
}

function polygon(v: unknown): LatLng[] {
  if (v == null) return [];
  const arr = typeof v === 'string' ? JSON.parse(v) : v;
  if (!Array.isArray(arr) || arr.length > 1000) throw new ValidationError('polygon: ungültig');
  return arr.map((p) => {
    const lat = num(p?.lat, 'polygon.lat', -90, 90);
    const lng = num(p?.lng, 'polygon.lng', -180, 180);
    if (lat == null || lng == null) throw new ValidationError('polygon: ungültiger Punkt');
    return { lat, lng };
  });
}

function color(v: unknown): string {
  const s = str(v, 20, 'color') ?? '#F2C14E';
  if (!/^#[0-9a-fA-F]{6}$/.test(s)) throw new ValidationError('color: ungültig');
  return s;
}

function isoDate(v: unknown, field: string): string | null {
  const s = str(v, 40, field);
  if (s == null) return null;
  if (!/^\d{4}(-\d{2}(-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?)?)?$/.test(s)) throw new ValidationError(`${field}: ungültiges Datum`);
  // Kalenderprüfung (kein 32.13., 29.02. nur in Schaltjahren)
  if (s.length >= 10 ? !isValidIsoDate(s) : s.length === 7 && !(Number(s.slice(5, 7)) >= 1 && Number(s.slice(5, 7)) <= 12)) {
    throw new ValidationError(`${field}: ungültiges Datum`);
  }
  return s;
}

function bit(v: unknown, field: string, nullable: boolean): number | null {
  if (v == null || v === '') {
    if (nullable) return null;
    return 0;
  }
  if (v === true || v === 1 || v === '1') return 1;
  if (v === false || v === 0 || v === '0') return 0;
  throw new ValidationError(`${field}: 0 oder 1 erwartet`);
}

function parseMaybeJson(v: unknown, field: string): unknown {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    throw new ValidationError(`${field}: ungültig`);
  }
}

/**
 * Schadensbefund {schadensart: grad 1–3}. Unbekannte Schadensarten (z. B. von
 * neueren App-Versionen) werden verworfen statt die ganze Änderung abzulehnen;
 * ungültige Grade sind ein Fehler. Leer → null.
 */
function damages(v: unknown): Record<string, number> | null {
  if (v == null || v === '') return null;
  const o = parseMaybeJson(v, 'damages');
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new ValidationError('damages: ungültig');
  const out: Record<string, number> = {};
  for (const k of DAMAGE_TYPE_VALUES) {
    if (!(k in o)) continue;
    const g = int((o as Record<string, unknown>)[k], `damages.${k}`, 1, 3);
    if (g != null) out[k] = g;
  }
  return Object.keys(out).length ? out : null;
}

/** Habitatmerkmale (Liste). Unbekannte Werte werden verworfen, Reihenfolge wie HABITAT_VALUES. Leer → null. */
function habitat(v: unknown): string[] | null {
  if (v == null || v === '') return null;
  const a = parseMaybeJson(v, 'habitat');
  if (!Array.isArray(a) || a.length > 50) throw new ValidationError('habitat: ungültig');
  const set = new Set(a.filter((x): x is string => typeof x === 'string' && HABITAT.has(x)));
  const out = HABITAT_VALUES.filter((h) => set.has(h));
  return out.length ? out : null;
}

/** Maß mit Plausibilitätsgrenzen; Meter auf 0,1 m, Zentimeter ganzzahlig gerundet. */
function measure(field: keyof typeof MEASURE_LIMITS) {
  const l = MEASURE_LIMITS[field];
  return (v: unknown) => {
    const n = num(v, field);
    if (n == null) return null;
    if (n < l.min || n > l.max) throw new ValidationError(`${l.label}: ${l.min}–${l.max} ${l.unit} erwartet`);
    return l.unit === 'm' ? Math.round(n * 10) / 10 : Math.round(n);
  };
}

type Cleaner = (v: unknown) => unknown;

const CLEAN: Record<SyncTable, Record<string, Cleaner>> = {
  meadows: {
    name: (v) => reqStr(v, 200, 'name').trim(),
    notes: (v) => str(v, 20000, 'notes'),
    owner_info: (v) => str(v, 2000, 'owner_info'),
    polygon,
    color,
    visibility: (v) => sanitizeVisibility(typeof v === 'string' ? JSON.parse(v) : v),
    self_pick: (v) => bit(v, 'self_pick', false),
    parcel: (v) => str(v, 500, 'parcel'),
    funding_program: (v) => str(v, 300, 'funding_program'),
    contract_number: (v) => str(v, 200, 'contract_number'),
    managed_since: (v) => isoDate(v, 'managed_since'),
  },
  varieties: {
    name: (v) => reqStr(v, 200, 'name').trim(),
    synonyms: (v) => str(v, 1000, 'synonyms'),
    ripening_month: (v) => int(v, 'ripening_month', 1, 12),
    eating_ripeness: (v) => str(v, 200, 'eating_ripeness'),
    taste: (v) => str(v, 1000, 'taste'),
    usage: (v) => str(v, 1000, 'usage'),
    species: (v) => oneOf(v, SPECIES, 'species') ?? DEFAULT_SPECIES,
    notes: (v) => str(v, 5000, 'notes'),
    bloom: (v) => oneOf(v, BLOOM, 'bloom'),
    ploidy: (v) => int(v, 'ploidy', 2, 3),
  },
  trees: {
    short_id: (v) => {
      const s = str(v, 10, 'short_id');
      if (s != null && !isValidShortId(s)) throw new ValidationError('short_id: ungültig');
      return s;
    },
    meadow_id: (v) => uuidOrNull(v, 'meadow_id'),
    label: (v) => str(v, 100, 'label'),
    lat: (v) => num(v, 'lat', -90, 90),
    lng: (v) => num(v, 'lng', -180, 180),
    position_source: (v) => oneOf(v, new Set(['gps', 'manual']), 'position_source'),
    gps_accuracy: (v) => num(v, 'gps_accuracy', 0, 100000),
    planting_year: (v) => int(v, 'planting_year', 1000, 3000),
    stem_form: (v) => oneOf(v, STEM, 'stem_form'),
    crown_form: (v) => oneOf(v, CROWN, 'crown_form'),
    rootstock: (v) => str(v, 200, 'rootstock'),
    notes: (v) => str(v, 20000, 'notes'),
    sponsorship: (v) => str(v, 500, 'sponsorship'),
    visibility: (v) => (v == null ? null : sanitizeVisibility(typeof v === 'string' ? JSON.parse(v) : v)),
    self_pick: (v) => bit(v, 'self_pick', true),
    species: (v) => oneOf(v, SPECIES, 'species') ?? DEFAULT_SPECIES,
    tree_status: (v) => oneOf(v, TREE_STATUS, 'tree_status') ?? DEFAULT_TREE_STATUS,
    status_date: (v) => isoDate(v, 'status_date'),
    vitality: (v) => int(v, 'vitality', 1, VITALITY_MAX),
    care_state: (v) => oneOf(v, CARE, 'care_state'),
    trunk_circumference_cm: measure('trunk_circumference_cm'),
    trunk_height_cm: measure('trunk_height_cm'),
    tree_height_m: measure('tree_height_m'),
    crown_diameter_m: measure('crown_diameter_m'),
    measured_at: (v) => isoDate(v, 'measured_at'),
    planting_year_estimated: (v) => bit(v, 'planting_year_estimated', false),
    damages,
    habitat,
  },
  grafts: {
    tree_id: (v) => uuidOrNull(v, 'tree_id'),
    variety_id: (v) => uuidOrNull(v, 'variety_id'),
    working_name: (v) => str(v, 200, 'working_name'),
    graft_year: (v) => int(v, 'graft_year', 1000, 3000),
    crown_section: (v) => str(v, 200, 'crown_section'),
    status: (v) => oneOf(v, STATUS, 'status') ?? 'unbestimmt',
    determined_at: (v) => isoDate(v, 'determined_at'),
    determined_by: (v) => str(v, 200, 'determined_by'),
    determination_notes: (v) => str(v, 20000, 'determination_notes'),
    is_main: (v) => bit(v, 'is_main', false),
  },
  determinations: {
    tree_id: (v) => uuidOrNull(v, 'tree_id'),
    graft_id: (v) => uuidOrNull(v, 'graft_id'),
    date: (v) => {
      const d = isoDate(v, 'date');
      if (!d) throw new ValidationError('date: fehlt');
      return d;
    },
    determined_by: (v) => str(v, 200, 'determined_by'),
    status: (v) => oneOf(v, STATUS, 'status') ?? 'unbestimmt',
    variety_id: (v) => uuidOrNull(v, 'variety_id'),
    method: (v) => oneOf(v, METHOD, 'method'),
    sample_count: (v) => int(v, 'sample_count', 0, 10000),
    notes: (v) => str(v, 20000, 'notes'),
  },
  logs: {
    tree_id: (v) => uuidOrNull(v, 'tree_id'),
    graft_id: (v) => uuidOrNull(v, 'graft_id'),
    type: (v) => {
      const t = oneOf(v, LOGT, 'type');
      if (!t) throw new ValidationError('type: fehlt');
      return t;
    },
    date: (v) => {
      const d = isoDate(v, 'date');
      if (!d) throw new ValidationError('date: fehlt');
      return d;
    },
    bonitur: (v) => int(v, 'bonitur', 0, 5),
    kg: (v) => num(v, 'kg', 0, 1000000),
    duration_min: (v) => int(v, 'duration_min', 0, 1000000),
    notes: (v) => str(v, 20000, 'notes'),
    author: (v) => str(v, 500, 'author'),
    amount: (v) => num(v, 'amount', 0, 1000000),
    unit: (v) => oneOf(v, UNIT, 'unit'),
  },
  photos: {
    tree_id: (v) => uuidOrNull(v, 'tree_id'),
    graft_id: (v) => uuidOrNull(v, 'graft_id'),
    log_id: (v) => uuidOrNull(v, 'log_id'),
    kind: (v) => oneOf(v, KINDS, 'kind') ?? 'allgemein',
    taken_at: (v) => isoDate(v, 'taken_at'),
    caption: (v) => str(v, 2000, 'caption'),
  },
  tasks: {
    tree_id: (v) => uuidOrNull(v, 'tree_id'),
    meadow_id: (v) => uuidOrNull(v, 'meadow_id'),
    type: (v) => {
      const t = oneOf(v, LOGT, 'type');
      if (!t) throw new ValidationError('type: fehlt');
      return t;
    },
    due: (v) => {
      const d = isoDate(v, 'due');
      if (!d) throw new ValidationError('due: fehlt');
      return d;
    },
    notes: (v) => str(v, 20000, 'notes'),
    done_at: (v) => isoDate(v, 'done_at'),
    done_log_id: (v) => uuidOrNull(v, 'done_log_id'),
  },
};

/** Liefert nur bekannte, gültige Felder (inkl. created_at/updated_at/deleted_at). */
export function cleanFields(table: SyncTable, fields: Record<string, unknown>): Record<string, unknown> {
  if (!fields || typeof fields !== 'object') throw new ValidationError('fields fehlt');
  const out: Record<string, unknown> = {};
  for (const k of SYNC_FIELDS[table]) {
    if (!(k in fields)) continue;
    out[k] = CLEAN[table][k](fields[k]);
  }
  for (const k of META_FIELDS) {
    if (!(k in fields)) continue;
    out[k] = isoDate(fields[k], k);
  }
  if (table === 'trees') migrateLegacyStemForm(out);
  if (table === 'logs') normalizeHarvest(out);
  return out;
}

/**
 * Ältere Apps speichern Kronenformen (Spindel, Spalier) noch als Stammform.
 * Solche Werte werden in crown_form überführt (sofern nicht im selben Push eine
 * Kronenform mitkommt); die Stammhöhe ist dann unbekannt.
 */
function migrateLegacyStemForm(out: Record<string, unknown>) {
  const stem = out.stem_form;
  if (typeof stem !== 'string' || !LEGACY_STEM.has(stem)) return;
  out.stem_form = null;
  if (out.crown_form == null) out.crown_form = stem;
}

/**
 * Erntemenge: Kommen Menge und Einheit zusammen, setzt der Server kg aus der
 * Umrechnung (eine Quelle für die Auswertung). Menge geleert → Einheit leer.
 */
function normalizeHarvest(out: Record<string, unknown>) {
  if ('amount' in out && out.amount == null) {
    out.unit = null;
    return;
  }
  if (out.amount != null && out.unit != null) out.kg = harvestToKg(out.amount as number, out.unit as string);
}

export const isJsonField = (k: string) => JSON_FIELDS.has(k);
