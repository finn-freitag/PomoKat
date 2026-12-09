import {
  isUuid,
  isValidShortId,
  JSON_FIELDS,
  LOG_TYPE_VALUES,
  META_FIELDS,
  PHOTO_KIND_VALUES,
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

const STEM = new Set<string>(STEM_FORMS.map((s) => s.value));
const STATUS = new Set<string>(STATUS_ORDER);
const LOGT = new Set<string>(LOG_TYPE_VALUES);
const KINDS = new Set<string>(PHOTO_KIND_VALUES);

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
  },
  varieties: {
    name: (v) => reqStr(v, 200, 'name').trim(),
    synonyms: (v) => str(v, 1000, 'synonyms'),
    ripening_month: (v) => int(v, 'ripening_month', 1, 12),
    eating_ripeness: (v) => str(v, 200, 'eating_ripeness'),
    taste: (v) => str(v, 1000, 'taste'),
    usage: (v) => str(v, 1000, 'usage'),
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
    rootstock: (v) => str(v, 200, 'rootstock'),
    notes: (v) => str(v, 20000, 'notes'),
    sponsorship: (v) => str(v, 500, 'sponsorship'),
    visibility: (v) => (v == null ? null : sanitizeVisibility(typeof v === 'string' ? JSON.parse(v) : v)),
    self_pick: (v) => bit(v, 'self_pick', true),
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
  },
  photos: {
    tree_id: (v) => uuidOrNull(v, 'tree_id'),
    graft_id: (v) => uuidOrNull(v, 'graft_id'),
    log_id: (v) => uuidOrNull(v, 'log_id'),
    kind: (v) => oneOf(v, KINDS, 'kind') ?? 'allgemein',
    taken_at: (v) => isoDate(v, 'taken_at'),
    caption: (v) => str(v, 2000, 'caption'),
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
  return out;
}

export const isJsonField = (k: string) => JSON_FIELDS.has(k);
