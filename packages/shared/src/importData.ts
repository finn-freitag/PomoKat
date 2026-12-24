import { CARE_STATES, CROWN_FORMS, SPECIES, STATUS_ORDER, STEM_FORMS, TREE_STATUSES } from './constants';
import { parseGermanDate } from './date';
import type { LatLng } from './geo';
import { isValidShortId } from './ids';
import { normalizeSearch } from './search';
import type { CareState, CrownForm, DeterminationStatus, Species, StemForm, TreeStatus, Vitality } from './types';

export type ImportFormat = 'backup-json' | 'geojson' | 'csv' | 'kml' | 'gpx' | 'unknown';

export type ImportedGraft = {
  varietyName: string | null;
  workingName: string | null;
  status: DeterminationStatus;
  graftYear: number | null;
  crownSection: string | null;
  determinedAt: string | null;
  determinedBy: string | null;
  determinationNotes: string | null;
  isMain: boolean;
};

export type ImportedTree = {
  shortId: string | null;
  label: string | null;
  meadowName: string | null;
  lat: number | null;
  lng: number | null;
  positionSource: 'gps' | 'manual' | null;
  gpsAccuracy: number | null;
  species: Species;
  treeStatus: TreeStatus;
  plantingYear: number | null;
  plantingYearEstimated: boolean;
  stemForm: StemForm | null;
  crownForm: CrownForm | null;
  rootstock: string | null;
  trunkCircumferenceCm: number | null;
  trunkHeightCm: number | null;
  treeHeightM: number | null;
  crownDiameterM: number | null;
  vitality: Vitality | null;
  careState: CareState | null;
  selfPick: boolean | null;
  sponsorship: string | null;
  notes: string | null;
  grafts: ImportedGraft[];
};

export type ImportedMeadow = {
  name: string;
  polygon: LatLng[];
  notes: string | null;
  parcel: string | null;
  selfPick: boolean;
};

export type ParsedImportDataset = {
  format: Exclude<ImportFormat, 'backup-json' | 'unknown'>;
  meadows: ImportedMeadow[];
  trees: ImportedTree[];
  warnings: string[];
};

// ───────────────────────── ETRS89 / UTM → WGS84 ─────────────────────────

/**
 * Rechnet ETRS89 / WGS84-UTM-Koordinaten (Nordhalbkugel, Zone 32N / 33N, inkl.
 * führender Zonenkennziffer wie 32485123) in geographische Breite/Länge um.
 * Damit funktionieren Exporte aus QGIS, SEPP und Katasterämtern (EPSG:25832/25833) direkt.
 */
export function utmToLatLng(rawEasting: number, rawNorthing: number, explicitZone?: number): LatLng | null {
  let easting = rawEasting;
  let zone = explicitZone ?? 32;
  if (!explicitZone && easting >= 31_000_000 && easting < 35_000_000) {
    zone = Math.floor(easting / 1_000_000);
    easting = easting % 1_000_000;
  }
  if (easting < 100_000 || easting > 950_000 || rawNorthing < 4_500_000 || rawNorthing > 6_500_000) {
    return null;
  }

  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const k0 = 0.9996;
  const e2 = f * (2 - f);
  const ePrime2 = e2 / (1 - e2);
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));

  const x = easting - 500_000.0;
  const y = rawNorthing;
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256));

  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

  const sinPhi = Math.sin(phi1);
  const cosPhi = Math.cos(phi1);
  const tanPhi = Math.tan(phi1);
  const N1 = a / Math.sqrt(1 - e2 * sinPhi ** 2);
  const T1 = tanPhi ** 2;
  const C1 = ePrime2 * cosPhi ** 2;
  const R1 = (a * (1 - e2)) / (1 - e2 * sinPhi ** 2) ** 1.5;
  const D = x / (N1 * k0);

  const latRad =
    phi1 -
    ((N1 * tanPhi) / R1) *
      (D ** 2 / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * ePrime2) * D ** 4) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * ePrime2 - 3 * C1 ** 2) * D ** 6) / 720);

  const lng0 = (((zone - 1) * 6 - 180 + 3) * Math.PI) / 180;
  const lngRad =
    lng0 +
    (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * ePrime2 + 24 * T1 ** 2) * D ** 5) / 120) /
      cosPhi;

  const lat = (latRad * 180) / Math.PI;
  const lng = (lngRad * 180) / Math.PI;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: Math.round(lat * 1e7) / 1e7, lng: Math.round(lng * 1e7) / 1e7 };
}

function parseNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\s/g, '');
  if (!s) return null;
  // Deutsches Dezimalkomma (z. B. "51,1657000" oder "12,5"), aber Tausenderpunkt beachten
  const normalized = /^\d{1,3}(\.\d{3})+,\d+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function resolveCoords(xOrLng: unknown, yOrLat: unknown, utmZone?: number): LatLng | null {
  const x = parseNum(xOrLng);
  const y = parseNum(yOrLat);
  if (x == null || y == null) return null;
  if (utmZone) return utmToLatLng(x, y, utmZone);
  if (Math.abs(y) <= 90 && Math.abs(x) <= 180) {
    if (x === 0 && y === 0) return null;
    return { lat: y, lng: x };
  }
  return utmToLatLng(x, y);
}

// ───────────────────────── Fachwert-Erkennung ─────────────────────────

const normKey = (k: string) =>
  normalizeSearch(k)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export function parseImportedSpecies(raw: unknown): Species | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const s = normalizeSearch(raw);
  for (const def of SPECIES) {
    if (s === normalizeSearch(def.value) || s === normalizeSearch(def.label) || s === normalizeSearch(def.plural)) {
      return def.value;
    }
  }
  if (s.includes('apfel') || s.includes('malus')) return 'apfel';
  if (s.includes('birne') || s.includes('pyrus')) return 'birne';
  if (s.includes('sauer') && s.includes('kirsch')) return 'sauerkirsche';
  if (s.includes('weichsel')) return 'sauerkirsche';
  if (s.includes('kirsch') || s.includes('prunus avium')) return 'suesskirsche';
  if (s.includes('mirabell') || s.includes('reneklod') || s.includes('ringlo')) return 'mirabelle';
  if (s.includes('zwetsch') || s.includes('zwetschge') || s.includes('pflaum')) return 'zwetschge';
  if (s.includes('quitt') || s.includes('cydonia')) return 'quitte';
  if (s.includes('walnuss') || s === 'nuss' || s.includes('juglans')) return 'walnuss';
  if (s.includes('speierling') || s.includes('elsbeer') || s.includes('sorbus')) return 'speierling';
  return 'sonstige';
}

export function parseImportedStemForm(raw: unknown): { stemForm: StemForm | null; crownForm: CrownForm | null } {
  if (typeof raw !== 'string' || !raw.trim()) return { stemForm: null, crownForm: null };
  const s = normalizeSearch(raw);
  if (s === 'spindel' || s.includes('spindel')) return { stemForm: null, crownForm: 'spindel' };
  if (s === 'spalier' || s.includes('spalier')) return { stemForm: null, crownForm: 'spalier' };
  for (const f of STEM_FORMS) {
    if (!f.legacy && (s === normalizeSearch(f.value) || s === normalizeSearch(f.label))) return { stemForm: f.value, crownForm: null };
  }
  if (s === 'h' || s.includes('hochstamm')) return { stemForm: 'hochstamm', crownForm: null };
  if (s === 'ha' || s.includes('halbstamm') || s.includes('mittelstamm')) return { stemForm: 'halbstamm', crownForm: null };
  if (s.includes('viertelstamm') || s.includes('niederstamm')) return { stemForm: 'viertelstamm', crownForm: null };
  if (s.includes('busch')) return { stemForm: 'busch', crownForm: null };
  return { stemForm: null, crownForm: null };
}

function parseImportedCrownForm(raw: unknown): CrownForm | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const s = normalizeSearch(raw);
  for (const c of CROWN_FORMS) {
    if (s === normalizeSearch(c.value) || s === normalizeSearch(c.label)) return c.value;
  }
  if (s.includes('oeschberg') && s.includes('palmer')) return 'oeschberg_palmer';
  if (s.includes('pyramide') || s.includes('oeschberg')) return 'pyramidenkrone';
  if (s.includes('hohlkrone')) return 'hohlkrone';
  if (s.includes('naturkrone') || s.includes('rundkrone')) return 'naturkrone';
  if (s.includes('saeule')) return 'saeule';
  if (s.includes('verwildert')) return 'verwildert';
  return null;
}

export function parseImportedDeterminationStatus(raw: unknown): DeterminationStatus | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const s = normalizeSearch(raw);
  for (const st of STATUS_ORDER) {
    if (s === normalizeSearch(st)) return st;
  }
  if (s.includes('gesichert') || s === 'sicher' || s === 'bestimmt') return 'gesichert';
  if (s.includes('vermutet') || s.includes('verdacht') || s.includes('wahrscheinlich') || s.includes('unsicher')) return 'verdacht';
  if (s.includes('saemling')) return 'saemling';
  if (s.includes('unterlage')) return 'unterlage';
  if (s.includes('nicht bestimmbar') || s.includes('unbestimmbar')) return 'nicht_bestimmbar';
  if (s.includes('unbestimmt') || s.includes('offen') || s.includes('unbekannt')) return 'unbestimmt';
  return null;
}

function parseImportedTreeStatus(raw: unknown): TreeStatus {
  if (typeof raw !== 'string' || !raw.trim()) return 'lebend';
  const s = normalizeSearch(raw);
  for (const st of TREE_STATUSES) {
    if (s === normalizeSearch(st.value) || s === normalizeSearch(st.label)) return st.value;
  }
  if (s.includes('gefaellt') || s.includes('entfernt') || s.includes('gerodet')) return 'gefaellt';
  if (s.includes('abgestorben') || s === 'tot') return 'abgestorben';
  if (s.includes('abgaengig')) return 'abgaengig';
  return 'lebend';
}

function parseImportedVitality(raw: unknown): Vitality | null {
  const n = parseNum(raw);
  if (n != null && n >= 1 && n <= 4) return Math.round(n) as Vitality;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const s = normalizeSearch(raw);
  if (s.includes('stark') || s.includes('absterbend')) return 4;
  if (s.includes('deutlich')) return 3;
  if (s.includes('leicht')) return 2;
  if (s === 'vital' || s.startsWith('1')) return 1;
  return null;
}

function parseImportedCareState(raw: unknown): CareState | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const s = normalizeSearch(raw);
  for (const c of CARE_STATES) {
    if (s === normalizeSearch(c.value) || s === normalizeSearch(c.label)) return c.value;
  }
  if (s.includes('rueckstand')) return 'pflegerueckstand';
  if (s.includes('verwildert')) return 'verwildert';
  if (s.includes('gepflegt')) return 'gepflegt';
  return null;
}

function parseBool(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (['ja', 'yes', 'true', '1', 'x'].includes(s)) return true;
  if (['nein', 'no', 'false', '0'].includes(s)) return false;
  return null;
}

function parsePlantingYear(raw: unknown, currentYear = new Date().getFullYear()): { year: number | null; estimated: boolean } {
  if (raw == null || raw === '') return { year: null, estimated: false };
  const text = String(raw).trim();
  const estimated = /ca\.|circa|~|geschätzt|geschaetzt/i.test(text);
  const m = /\b(1[789]\d{2}|20\d{2})\b/.exec(text);
  if (!m) return { year: null, estimated: false };
  const y = Number(m[1]);
  if (y < 1750 || y > currentYear + 1) return { year: null, estimated: false };
  return { year: y, estimated };
}

const UNKNOWN_VARIETY_TOKENS = new Set([
  '',
  '-',
  '–',
  '?',
  'unbekannt',
  'unbestimmt',
  'unbestimmte sorte',
  'noch offen',
  'sorte noch nicht erfasst',
  'keine',
  'keine sorte',
  'k.a.',
  'n/a',
]);

function splitVarieties(raw: string): string[] {
  return raw
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s && !UNKNOWN_VARIETY_TOKENS.has(normalizeSearch(s)));
}

function buildTreeFromProps(props: Record<string, unknown>, coords: LatLng | null): ImportedTree {
  const dict: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      dict[normKey(k)] = v;
    }
  }
  const pick = (...keys: string[]): unknown => {
    for (const k of keys) {
      const nk = normKey(k);
      if (nk in dict) return dict[nk];
    }
    return undefined;
  };

  const rawShortId = String(pick('baum_id', 'short_id', 'kurz_id', 'plakette') ?? '').trim().toLowerCase();
  const shortId = isValidShortId(rawShortId) ? rawShortId : null;

  let label = pick('nummer', 'baum_nr', 'baumnr', 'baumnummer', 'tree_nr', 'nr', 'label', 'number', 'code') != null
    ? String(pick('nummer', 'baum_nr', 'baumnr', 'baumnummer', 'tree_nr', 'nr', 'label', 'number', 'code')).trim()
    : null;

  let varietyRaw = pick('sorten', 'sorte', 'hauptsorte', 'variety', 'varieties', 'cultivar', 'obstsorte');
  const workingNameRaw = pick('arbeitsname', 'working_name');

  // Falls nur ein kombinierter Name wie "12 · Schöner aus Boskoop" vorliegt (GPX/KML-Export)
  const rawName = pick('name', 'title', 'bezeichnung');
  if (!label && typeof rawName === 'string' && rawName.trim()) {
    const m = /^([^\s·]+)\s*·\s*(.+)$/.exec(rawName.trim());
    if (m) {
      if (!isValidShortId(m[1].toLowerCase()) || !shortId) label = m[1].trim();
      if (!varietyRaw) varietyRaw = m[2].trim();
    } else {
      label = rawName.trim().slice(0, 40);
    }
  }

  const meadowName = pick('flaeche', 'wiese', 'standort', 'meadow', 'meadow_name', 'gebiet', 'obstwiese') != null
    ? String(pick('flaeche', 'wiese', 'standort', 'meadow', 'meadow_name', 'gebiet', 'obstwiese')).trim() || null
    : null;

  let species = parseImportedSpecies(pick('obstart', 'art', 'baumart', 'species', 'gattung', 'type'));
  if (!species && typeof varietyRaw === 'string') {
    const inferred = parseImportedSpecies(varietyRaw);
    if (inferred && inferred !== 'sonstige') species = inferred;
  }

  const py = parsePlantingYear(pick('pflanzjahr', 'planting_year', 'baujahr', 'gepflanzt'));
  const explicitEst = parseBool(pick('pflanzjahr_geschaetzt', 'planting_year_estimated'));
  const ageNum = parseNum(pick('alter', 'age'));
  const plantingYear = py.year ?? (ageNum != null && ageNum > 0 && ageNum < 300 ? new Date().getFullYear() - Math.round(ageNum) : null);
  const plantingYearEstimated = explicitEst ?? (py.estimated || (py.year == null && ageNum != null));

  const stemParsed = parseImportedStemForm(pick('stammform', 'stem_form', 'erziehungsform', 'wuchsform'));
  const crownForm = parseImportedCrownForm(pick('kronenform', 'crown_form')) ?? stemParsed.crownForm;

  let trunkCirc = parseNum(pick('stammumfang_cm', 'stammumfang', 'stu', 'stu_cm', 'trunk_circumference_cm', 'umfang'));
  if (trunkCirc == null) {
    const bhd = parseNum(pick('bhd', 'bhd_cm', 'stammdurchmesser', 'stammdurchmesser_cm'));
    if (bhd != null && bhd > 0) trunkCirc = Math.round(bhd * Math.PI);
  } else if (trunkCirc > 0 && trunkCirc < 6 && pick('stammumfang_m') != null) {
    trunkCirc = Math.round(trunkCirc * 100);
  }

  const trunkHeight = parseNum(pick('stammhoehe_cm', 'stammhoehe', 'trunk_height_cm'));
  const treeHeight = parseNum(pick('baumhoehe_m', 'baumhoehe', 'hoehe', 'hoehe_m', 'tree_height_m', 'height'));
  const crownDiam = parseNum(pick('kronendurchmesser_m', 'kronendurchmesser', 'krone_m', 'krone', 'crown_diameter_m'));

  const detStatus = parseImportedDeterminationStatus(pick('bestimmung', 'bestimmungsstatus', 'status', 'determination'));
  const detAtRaw = pick('bestimmt_am', 'determined_at');
  const detAt = typeof detAtRaw === 'string' && detAtRaw.trim() ? (parseGermanDate(detAtRaw) ?? detAtRaw.trim().slice(0, 10)) : null;
  const detBy = pick('bestimmt_von', 'determined_by', 'bestimmer') != null ? String(pick('bestimmt_von', 'determined_by', 'bestimmer')).trim() || null : null;
  const detNotes = pick('begruendung', 'determination_notes') != null ? String(pick('begruendung', 'determination_notes')).trim() || null : null;
  const graftYearNum = parseNum(pick('veredelungsjahr', 'graft_year'));
  const crownSection = pick('kronenbereich', 'crown_section') != null ? String(pick('kronenbereich', 'crown_section')).trim() || null : null;
  const isMainBool = parseBool(pick('hauptsorte', 'is_main'));

  const grafts: ImportedGraft[] = [];
  const varietiesList = typeof varietyRaw === 'string' ? splitVarieties(varietyRaw) : [];
  const workingName = typeof workingNameRaw === 'string' && workingNameRaw.trim() ? workingNameRaw.trim() : null;

  if (varietiesList.length > 0) {
    varietiesList.forEach((vName, idx) => {
      grafts.push({
        varietyName: vName,
        workingName: idx === 0 ? workingName : null,
        status: detStatus ?? 'verdacht',
        graftYear: idx === 0 && graftYearNum != null ? Math.round(graftYearNum) : null,
        crownSection: idx === 0 ? crownSection : null,
        determinedAt: idx === 0 ? detAt : null,
        determinedBy: idx === 0 ? detBy : null,
        determinationNotes: idx === 0 ? detNotes : null,
        isMain: idx === 0 ? (isMainBool ?? true) : false,
      });
    });
  } else if (workingName || (detStatus && detStatus !== 'unbestimmt')) {
    grafts.push({
      varietyName: null,
      workingName,
      status: detStatus ?? 'unbestimmt',
      graftYear: graftYearNum != null ? Math.round(graftYearNum) : null,
      crownSection,
      determinedAt: detAt,
      determinedBy: detBy,
      determinationNotes: detNotes,
      isMain: isMainBool ?? true,
    });
  }

  const posSrcRaw = String(pick('position_quelle', 'positionsquelle', 'position_source') ?? '').toLowerCase();
  const positionSource: 'gps' | 'manual' | null = coords
    ? posSrcRaw.includes('gps')
      ? 'gps'
      : 'manual'
    : null;
  const gpsAcc = parseNum(pick('gps_genauigkeit_m', 'gps_genauigkeit', 'gps_accuracy', 'accuracy'));

  const rootstock = pick('unterlage', 'rootstock') != null ? String(pick('unterlage', 'rootstock')).trim() || null : null;
  const sponsorship = pick('patenschaft', 'pate', 'sponsorship', 'sponsor') != null
    ? String(pick('patenschaft', 'pate', 'sponsorship', 'sponsor')).trim() || null
    : null;
  const notes = pick('notizen', 'notiz', 'bemerkung', 'bemerkungen', 'notes', 'kommentar', 'beschreibung', 'comment') != null
    ? String(pick('notizen', 'notiz', 'bemerkung', 'bemerkungen', 'notes', 'kommentar', 'beschreibung', 'comment')).trim() || null
    : null;

  return {
    shortId,
    label: label || null,
    meadowName,
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
    positionSource,
    gpsAccuracy: gpsAcc != null && gpsAcc > 0 ? Math.round(gpsAcc * 10) / 10 : null,
    species: species ?? 'apfel',
    treeStatus: parseImportedTreeStatus(pick('zustand', 'tree_status', 'baumzustand')),
    plantingYear,
    plantingYearEstimated,
    stemForm: stemParsed.stemForm,
    crownForm,
    rootstock: rootstock === '–' ? null : rootstock,
    trunkCircumferenceCm: trunkCirc != null && trunkCirc > 0 ? Math.round(trunkCirc) : null,
    trunkHeightCm: trunkHeight != null && trunkHeight > 0 ? Math.round(trunkHeight) : null,
    treeHeightM: treeHeight != null && treeHeight > 0 ? Math.round(treeHeight * 10) / 10 : null,
    crownDiameterM: crownDiam != null && crownDiam > 0 ? Math.round(crownDiam * 10) / 10 : null,
    vitality: parseImportedVitality(pick('vitalitaet', 'vitality')),
    careState: parseImportedCareState(pick('pflegezustand', 'care_state')),
    selfPick: parseBool(pick('selbstpfluecken', 'self_pick')),
    sponsorship,
    notes,
    grafts,
  };
}

// ───────────────────────── Format-Erkennung ─────────────────────────

export function detectImportFormat(filename: string, content: string): ImportFormat {
  const lower = filename.trim().toLowerCase();
  const trimmed = content.replace(/^\uFEFF/, '').trim();

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        if (obj.app === 'PomoKat' && obj.data && typeof obj.data === 'object') return 'backup-json';
        if (obj.type === 'FeatureCollection' || obj.type === 'Feature' || obj.type === 'Point' || obj.type === 'Polygon' || Array.isArray(obj.features)) {
          return 'geojson';
        }
      }
    } catch {}
  }

  if (lower.endsWith('.geojson')) return 'geojson';
  if (lower.endsWith('.kml') || /<kml[\s>]/i.test(trimmed)) return 'kml';
  if (lower.endsWith('.gpx') || /<gpx[\s>]/i.test(trimmed)) return 'gpx';
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) return 'csv';
  if (trimmed.includes(';') || trimmed.includes(',') || trimmed.includes('\t')) return 'csv';
  return 'unknown';
}

// ───────────────────────── 1. GeoJSON ─────────────────────────

function detectGeoJsonUtmZone(root: Record<string, unknown>): number | undefined {
  const crs = root.crs as { properties?: { name?: string } } | undefined;
  const name = crs?.properties?.name ?? '';
  if (/25832|32632/.test(name)) return 32;
  if (/25833|32633/.test(name)) return 33;
  return undefined;
}

function ringToLatLng(ring: unknown, utmZone?: number): LatLng[] {
  if (!Array.isArray(ring)) return [];
  const pts: LatLng[] = [];
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const ll = resolveCoords(pt[0], pt[1], utmZone);
    if (ll) pts.push(ll);
  }
  if (pts.length >= 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.abs(first.lat - last.lat) < 1e-8 && Math.abs(first.lng - last.lng) < 1e-8) {
      pts.pop();
    }
  }
  return pts;
}

export function parseGeoJsonImport(text: string): ParsedImportDataset {
  const clean = text.replace(/^\uFEFF/, '').trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(clean);
  } catch {
    throw new Error('Ungültige GeoJSON-Datei.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('Leere GeoJSON-Datei.');
  const root = parsed as Record<string, unknown>;
  const utmZone = detectGeoJsonUtmZone(root);

  const features: Record<string, unknown>[] =
    root.type === 'FeatureCollection' && Array.isArray(root.features)
      ? (root.features as Record<string, unknown>[])
      : root.type === 'Feature'
        ? [root]
        : [{ type: 'Feature', geometry: root, properties: {} }];

  const meadows: ImportedMeadow[] = [];
  const trees: ImportedTree[] = [];
  const warnings: string[] = [];

  for (const [idx, feat] of features.entries()) {
    if (!feat || typeof feat !== 'object') continue;
    const geom = feat.geometry as { type?: string; coordinates?: unknown } | null;
    const props = (feat.properties && typeof feat.properties === 'object' ? feat.properties : {}) as Record<string, unknown>;
    if (!geom || !geom.type) {
      if (Object.keys(props).length > 0) trees.push(buildTreeFromProps(props, null));
      continue;
    }

    if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
      const ll = resolveCoords(geom.coordinates[0], geom.coordinates[1], utmZone);
      if (!ll) warnings.push(`Punkt #${idx + 1}: Koordinaten außerhalb des gültigen Bereichs.`);
      trees.push(buildTreeFromProps(props, ll));
    } else if (geom.type === 'MultiPoint' && Array.isArray(geom.coordinates)) {
      for (const c of geom.coordinates) {
        if (!Array.isArray(c)) continue;
        trees.push(buildTreeFromProps(props, resolveCoords(c[0], c[1], utmZone)));
      }
    } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      const poly = ringToLatLng(geom.coordinates[0], utmZone);
      if (poly.length >= 3) {
        meadows.push({
          name: String(props.name ?? props.Name ?? props.flaeche ?? props.bezeichnung ?? `Fläche ${meadows.length + 1}`).trim(),
          polygon: poly,
          notes: props.notizen != null || props.notes != null ? String(props.notizen ?? props.notes).trim() || null : null,
          parcel: props.flurstueck != null || props.parcel != null ? String(props.flurstueck ?? props.parcel).trim() || null : null,
          selfPick: parseBool(props.selbstpfluecken ?? props.self_pick) ?? false,
        });
      }
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      geom.coordinates.forEach((polyCoords: unknown, pIdx: number) => {
        if (!Array.isArray(polyCoords)) return;
        const poly = ringToLatLng(polyCoords[0], utmZone);
        if (poly.length >= 3) {
          const baseName = String(props.name ?? props.Name ?? props.flaeche ?? `Fläche ${meadows.length + 1}`).trim();
          meadows.push({
            name: geom.coordinates && (geom.coordinates as unknown[]).length > 1 ? `${baseName} (${pIdx + 1})` : baseName,
            polygon: poly,
            notes: props.notizen != null || props.notes != null ? String(props.notizen ?? props.notes).trim() || null : null,
            parcel: props.flurstueck != null || props.parcel != null ? String(props.flurstueck ?? props.parcel).trim() || null : null,
            selfPick: parseBool(props.selbstpfluecken ?? props.self_pick) ?? false,
          });
        }
      });
    }
  }

  return { format: 'geojson', meadows, trees, warnings };
}

// ───────────────────────── 2. CSV / TSV ─────────────────────────

function detectCsvDelimiter(headerLine: string): string {
  const candidates = [';', '\t', ','];
  let best = ';';
  let bestCount = -1;
  for (const delim of candidates) {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < headerLine.length; i++) {
      const ch = headerLine[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

export function parseCsvRows(text: string, delimiter?: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstBreak = clean.search(/\r?\n/);
  const firstLine = firstBreak >= 0 ? clean.slice(0, firstBreak) : clean;
  const delim = delimiter ?? detectCsvDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

function parseWktPoint(wkt: string): LatLng | null {
  const m = /POINT\s*(?:Z|M|ZM)?\s*\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)/i.exec(wkt);
  if (!m) return null;
  return resolveCoords(Number(m[1]), Number(m[2]));
}

export function parseCsvImport(text: string): ParsedImportDataset {
  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    return { format: 'csv', meadows: [], trees: [], warnings: ['Die CSV-Datei enthält keine Datenzeilen.'] };
  }

  const headers = rows[0].map((h) => h.replace(/^'/, '').trim());
  const normHeaders = headers.map(normKey);
  const findCol = (...names: string[]) => {
    const targets = names.map(normKey);
    return normHeaders.findIndex((h) => targets.includes(h));
  };

  const latIdx = findCol('breite', 'lat', 'latitude', 'y', 'hochwert', 'nord', 'northing', 'breitengrad');
  const lngIdx = findCol('laenge', 'lng', 'lon', 'long', 'longitude', 'x', 'rechtswert', 'ost', 'easting', 'laengengrad');
  const wktIdx = findCol('wkt', 'geom', 'geometry', 'wkt_geom', 'the_geom');
  const isGraftSheet = normHeaders.includes('hauptsorte') && normHeaders.includes('kronenbereich');

  const trees: ImportedTree[] = [];
  const byTreeKey = new Map<string, ImportedTree>();
  const warnings: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const props: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (!h) return;
      let val = (cells[idx] ?? '').trim();
      // Formel-Schutz-Hochkomma aus PomoKat-Export entfernen
      if (val.startsWith("'") && /^[=+\-@]/.test(val.slice(1))) val = val.slice(1);
      props[h] = val;
    });

    let coords: LatLng | null = null;
    if (latIdx >= 0 && lngIdx >= 0) {
      coords = resolveCoords(cells[lngIdx], cells[latIdx]);
    }
    if (!coords && wktIdx >= 0 && cells[wktIdx]) {
      coords = parseWktPoint(cells[wktIdx]);
    }

    const tree = buildTreeFromProps(props, coords);
    if (!tree.label && !tree.shortId && tree.lat == null && !tree.grafts.length && !tree.notes) {
      warnings.push(`Zeile ${r + 1} übersprungen (leer).`);
      continue;
    }

    // Bei Sorten-CSV („je Sorte am Baum“) mehrere Zeilen desselben Baums zusammenführen
    if (isGraftSheet && tree.shortId) {
      const existing = byTreeKey.get(tree.shortId);
      if (existing) {
        for (const g of tree.grafts) existing.grafts.push(g);
        continue;
      }
      byTreeKey.set(tree.shortId, tree);
    }

    trees.push(tree);
  }

  return { format: 'csv', meadows: [], trees, warnings };
}

// ───────────────────────── 3. KML & 4. GPX (XML) ─────────────────────────

function xmlUnescape(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .trim();
}

function extractTag(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = re.exec(xml);
  return m ? xmlUnescape(m[1]) : null;
}

/** Liest Schlüssel-Wert-Zeilen wie „Baum-ID: 3tgsp\nSorten: Boskoop“ aus Beschreibungstexten. */
function parseDescriptionPairs(desc: string | null): { props: Record<string, string>; plainNotes: string | null } {
  if (!desc) return { props: {}, plainNotes: null };
  const clean = desc.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ');
  const knownKeys = new Set(
    [
      'baum_id', 'flaeche', 'obstart', 'sorten', 'sorte', 'bestimmung', 'zustand',
      'pflanzjahr', 'stammform', 'unterlage', 'letzter_schnitt', 'notizen', 'nummer',
    ].map(normKey),
  );
  const props: Record<string, string> = {};
  const extraLines: string[] = [];

  for (const rawLine of clean.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon > 0 && colon < 28) {
      const k = normKey(line.slice(0, colon));
      const v = line.slice(colon + 1).trim();
      if (knownKeys.has(k) && v) {
        props[k] = v;
        continue;
      }
    }
    extraLines.push(line);
  }
  return { props, plainNotes: extraLines.length ? extraLines.join('\n') : null };
}

function parseKmlCoordsList(raw: string): LatLng[] {
  const pts: LatLng[] = [];
  for (const token of raw.trim().split(/\s+/)) {
    const parts = token.split(',');
    if (parts.length < 2) continue;
    const ll = resolveCoords(parts[0], parts[1]);
    if (ll) pts.push(ll);
  }
  if (pts.length >= 2) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (Math.abs(a.lat - b.lat) < 1e-8 && Math.abs(a.lng - b.lng) < 1e-8) pts.pop();
  }
  return pts;
}

export function parseKmlImport(text: string): ParsedImportDataset {
  const meadows: ImportedMeadow[] = [];
  const trees: ImportedTree[] = [];
  const warnings: string[] = [];

  const placemarkRe = /<Placemark(?:\s[^>]*)?>([\s\S]*?)<\/Placemark>/gi;
  let match: RegExpExecArray | null;

  while ((match = placemarkRe.exec(text)) !== null) {
    const block = match[1];
    const name = extractTag(block, 'name');
    const description = extractTag(block, 'description');
    const { props, plainNotes } = parseDescriptionPairs(description);
    if (name) props.name = name;
    if (plainNotes && !props.notizen) props.notizen = plainNotes;

    // ExtendedData: <Data name="…"><value>…</value></Data> und <SimpleData name="…">…</SimpleData>
    const dataRe = /<Data\s+[^>]*name=["']([^"']+)["'][^>]*>[\s\S]*?<value>([\s\S]*?)<\/value>[\s\S]*?<\/Data>/gi;
    let dm: RegExpExecArray | null;
    while ((dm = dataRe.exec(block)) !== null) {
      props[dm[1]] = xmlUnescape(dm[2]);
    }
    const simpleRe = /<SimpleData\s+[^>]*name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/SimpleData>/gi;
    while ((dm = simpleRe.exec(block)) !== null) {
      props[dm[1]] = xmlUnescape(dm[2]);
    }

    const polyBlock = /<Polygon[\s>]([\s\S]*?)<\/Polygon>/i.exec(block);
    if (polyBlock) {
      const outer = /<outerBoundaryIs[\s>]([\s\S]*?)<\/outerBoundaryIs>/i.exec(polyBlock[1])?.[1] ?? polyBlock[1];
      const coordsRaw = extractTag(outer, 'coordinates');
      const poly = coordsRaw ? parseKmlCoordsList(coordsRaw) : [];
      if (poly.length >= 3) {
        meadows.push({
          name: name || String(props.flaeche ?? `Fläche ${meadows.length + 1}`),
          polygon: poly,
          notes: props.notizen ?? null,
          parcel: props.flurstueck ?? props.parcel ?? null,
          selfPick: parseBool(props.selbstpfluecken) ?? false,
        });
      }
      continue;
    }

    const pointBlock = /<Point[\s>]([\s\S]*?)<\/Point>/i.exec(block);
    if (pointBlock) {
      const coordsRaw = extractTag(pointBlock[1], 'coordinates');
      const pt = coordsRaw ? parseKmlCoordsList(coordsRaw)[0] ?? null : null;
      if (!pt) warnings.push(`Placemark „${name ?? '?'}“: keine gültigen Punkt-Koordinaten.`);
      trees.push(buildTreeFromProps(props, pt));
    }
  }

  return { format: 'kml', meadows, trees, warnings };
}

export function parseGpxImport(text: string): ParsedImportDataset {
  const meadows: ImportedMeadow[] = [];
  const trees: ImportedTree[] = [];
  const warnings: string[] = [];

  const wptRe = /<wpt\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/wpt>)/gi;
  let match: RegExpExecArray | null;

  while ((match = wptRe.exec(text)) !== null) {
    const attrs = match[1];
    const body = match[2] ?? '';
    const latAttr = /\blat=["']([^"']+)["']/i.exec(attrs)?.[1];
    const lonAttr = /\blon=["']([^"']+)["']/i.exec(attrs)?.[1];
    const coords = resolveCoords(lonAttr, latAttr);
    if (!coords) {
      warnings.push('Wegpunkt ohne gültige Koordinaten übersprungen.');
      continue;
    }

    const name = extractTag(body, 'name');
    const desc = extractTag(body, 'desc') ?? extractTag(body, 'cmt');
    const type = extractTag(body, 'type');
    const { props, plainNotes } = parseDescriptionPairs(desc);
    if (name) props.name = name;
    if (type && !props.obstart) props.obstart = type;
    if (plainNotes && !props.notizen) props.notizen = plainNotes;

    trees.push(buildTreeFromProps(props, coords));
  }

  return { format: 'gpx', meadows, trees, warnings };
}

/** Universeller Einstieg für GeoJSON-, CSV-, KML- und GPX-Bestandsdaten. */
export function parseImportDataset(filename: string, text: string): ParsedImportDataset {
  const fmt = detectImportFormat(filename, text);
  if (fmt === 'backup-json') {
    throw new Error('Dies ist eine PomoKat-Datensicherung (JSON). Bitte über „Sicherung wiederherstellen“ importieren.');
  }
  if (fmt === 'geojson') return parseGeoJsonImport(text);
  if (fmt === 'kml') return parseKmlImport(text);
  if (fmt === 'gpx') return parseGpxImport(text);
  if (fmt === 'csv') return parseCsvImport(text);
  throw new Error('Dateiformat nicht erkannt. Unterstützt werden GeoJSON, CSV, KML und GPX.');
}
