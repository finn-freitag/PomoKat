import {
  bloomLabel,
  careStateLabel,
  crownFormLabel,
  determinationMethodLabel,
  formatDamages,
  formatHarvest,
  formatHabitat,
  logTypeDef,
  ploidyLabel,
  speciesLabel,
  statusDef,
  stemFormLabel,
  treeStatusDef,
  vitalityLabel,
} from './constants';
import { formatDate, toIsoDate } from './date';
import { participantsOf } from './stats';
import type { LatLng } from './geo';
import type { CrownForm, LogType, StemForm } from './types';

/**
 * Gemeinsame Exportformate für App und Web: GeoJSON (QGIS, Behörden,
 * Förderanträge), CSV (Tabellenkalkulation, mit BOM für Excel; je Baum oder
 * je Sorte am Baum für Sortenkartierungen), KML (Google Earth, viele
 * Kommunen), GPX (Feld-GPS-Geräte) und der Maßnahmennachweis je Fläche.
 *
 * Positionen: Exportiert werden nur die Daten, die der angemeldete Nutzer in
 * der App bzw. Cloud ohnehin sieht (eigene und freigegebene Bäume – auch eine
 * Lese-Freigabe zeigt die genaue Position). Öffentliche Sichtbarkeitsregeln
 * betreffen nur die öffentlichen Seiten, nicht den eigenen Export.
 */

export type ExportTree = {
  id: string;
  short_id: string;
  label: string | null;
  meadow_name: string | null;
  varieties: string | null;
  worst_status: string | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  rootstock: string | null;
  last_cut: string | null;
  lat: number | null;
  lng: number | null;
  position_source: string | null;
  gps_accuracy: number | null;
  notes: string | null;
  self_pick?: boolean;
  // Datenstand 2 (optional, damit ältere Aufrufer kompatibel bleiben)
  crown_form?: CrownForm | null;
  species?: string | null;
  tree_status?: string | null;
  status_date?: string | null;
  vitality?: number | null;
  care_state?: string | null;
  trunk_circumference_cm?: number | null;
  trunk_height_cm?: number | null;
  tree_height_m?: number | null;
  crown_diameter_m?: number | null;
  measured_at?: string | null;
  planting_year_estimated?: number | null;
  damages?: Partial<Record<string, number>> | null;
  habitat?: string[] | null;
};

/** Zusatzspalten für Obstart, Zustand, Maße, Schäden und Habitat (GeoJSON-Eigenschaften und CSV). */
function extraColumns(t: ExportTree) {
  return {
    obstart: speciesLabel(t.species),
    kronenform: t.crown_form ? crownFormLabel(t.crown_form) : null,
    zustand: treeStatusDef(t.tree_status).label,
    zustand_datum: t.status_date ?? null,
    vitalitaet: t.vitality != null ? vitalityLabel(t.vitality) : null,
    pflegezustand: t.care_state ? careStateLabel(t.care_state) : null,
    pflanzjahr_geschaetzt: t.planting_year_estimated === 1,
    stammumfang_cm: t.trunk_circumference_cm ?? null,
    stammhoehe_cm: t.trunk_height_cm ?? null,
    baumhoehe_m: t.tree_height_m ?? null,
    kronendurchmesser_m: t.crown_diameter_m ?? null,
    gemessen_am: t.measured_at ?? null,
    schaeden: formatDamages(t.damages) || null,
    habitat: formatHabitat(t.habitat) || null,
  };
}

export type ExportMeadow = { id: string; name: string; polygon: LatLng[]; tree_count: number; notes: string | null; self_pick?: number };

export function buildGeoJSON(trees: ExportTree[], meadows: ExportMeadow[]) {
  const features = [
    ...meadows
      .filter((m) => m.polygon.length >= 3)
      .map((m) => ({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [[...m.polygon, m.polygon[0]].map((p) => [p.lng, p.lat])] },
        properties: { kind: 'flaeche', id: m.id, name: m.name, baeume: m.tree_count, notizen: m.notes, selbstpfluecken: m.self_pick === 1 },
      })),
    ...trees
      .filter((t) => t.lat != null && t.lng != null)
      .map((t) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [t.lng, t.lat] },
        properties: {
          kind: 'baum',
          id: t.id,
          baum_id: t.short_id,
          nummer: t.label,
          flaeche: t.meadow_name,
          sorten: t.varieties,
          bestimmung: t.worst_status ? statusDef(t.worst_status).label : null,
          pflanzjahr: t.planting_year,
          stammform: stemFormLabel(t.stem_form),
          unterlage: t.rootstock,
          letzter_schnitt: t.last_cut,
          position_quelle: t.position_source,
          gps_genauigkeit_m: t.gps_accuracy,
          selbstpfluecken: t.self_pick ?? false,
          ...extraColumns(t),
        },
      })),
  ];
  return { type: 'FeatureCollection', features };
}

/**
 * CSV-Zelle (Trenner „;“). Texte, die Excel/LibreOffice als Formel ausführen
 * würden (Beginn mit = + - @ Tab CR), bekommen ein vorangestelltes ' –
 * Zahlen (auch negative Koordinaten als Text) bleiben unverändert.
 */
export function csvCell(v: unknown) {
  if (v == null) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Koordinate mit Dezimalkomma (deutsches Excel, Trenner ist ohnehin „;“). */
export const csvCoord = (n: number | null | undefined) => (n == null ? null : n.toFixed(7).replace('.', ','));

const num = (n: number | null | undefined) => (n == null ? null : String(n).replace('.', ','));

export function buildCSV(trees: ExportTree[]): string {
  const header = [
    'Baum-ID', 'Nummer', 'Fläche', 'Obstart', 'Sorten', 'Bestimmung', 'Zustand', 'Zustand seit', 'Pflanzjahr', 'Pflanzjahr geschätzt',
    'Stammform', 'Kronenform', 'Unterlage', 'Stammumfang (cm)', 'Stammhöhe (cm)', 'Baumhöhe (m)', 'Kronendurchmesser (m)', 'Gemessen am',
    'Vitalität', 'Pflegezustand', 'Schäden', 'Habitat', 'Letzter Schnitt', 'Selbstpflücken', 'Breite', 'Länge', 'Notizen',
  ];
  const rows = trees.map((t) => {
    const x = extraColumns(t);
    return [
      t.short_id, t.label, t.meadow_name, x.obstart, t.varieties, t.worst_status ? statusDef(t.worst_status).label : null, x.zustand, x.zustand_datum, t.planting_year,
      x.pflanzjahr_geschaetzt ? 'ja' : 'nein', stemFormLabel(t.stem_form), x.kronenform, t.rootstock, x.stammumfang_cm, x.stammhoehe_cm,
      num(x.baumhoehe_m), num(x.kronendurchmesser_m), x.gemessen_am, x.vitalitaet, x.pflegezustand, x.schaeden, x.habitat, t.last_cut,
      t.self_pick ? 'ja' : 'nein', csvCoord(t.lat), csvCoord(t.lng), t.notes,
    ]
      .map(csvCell)
      .join(';');
  });
  // BOM, damit Excel Umlaute korrekt erkennt
  return '\uFEFF' + [header.join(';'), ...rows].join('\n');
}

// ───────────────────────── Je Sorte am Baum ─────────────────────────

/** Eine Sorte am Baum (Veredelung) für den Kartierungs-Export. */
export type ExportGraft = {
  tree_id: string;
  short_id: string;
  label: string | null;
  meadow_name: string | null;
  species?: string | null;
  tree_status?: string | null;
  planting_year?: number | null;
  stem_form?: StemForm | null;
  lat: number | null;
  lng: number | null;
  position_source?: string | null;
  gps_accuracy?: number | null;
  variety_name: string | null;
  synonyms?: string | null;
  working_name: string | null;
  is_main: number | null;
  graft_year: number | null;
  crown_section: string | null;
  status: string | null;
  determined_at: string | null;
  determined_by: string | null;
  determination_notes: string | null;
  /** Methode der maßgeblichen Bestimmung (aus der Historie) */
  determination_method?: string | null;
  /** Anzahl Bestimmungen in der Historie */
  determination_count?: number | null;
  bloom?: string | null;
  ploidy?: number | null;
};

/** CSV mit einer Zeile je Sorte am Baum (Sortenkartierung, Erhalternetzwerke). Status und Enums als lesbare Namen. */
export function buildGraftCSV(grafts: ExportGraft[]): string {
  const header = [
    'Baum-ID', 'Nummer', 'Fläche', 'Obstart', 'Zustand', 'Sorte', 'Synonyme', 'Arbeitsname', 'Hauptsorte', 'Kronenbereich', 'Veredelungsjahr',
    'Bestimmungsstatus', 'Bestimmt am', 'Bestimmt von', 'Methode', 'Bestimmungen (Anzahl)', 'Begründung', 'Blütezeit', 'Ploidie',
    'Pflanzjahr', 'Stammform', 'Breite', 'Länge', 'Positionsquelle', 'GPS-Genauigkeit (m)',
  ];
  const rows = grafts.map((g) =>
    [
      g.short_id, g.label, g.meadow_name, speciesLabel(g.species), treeStatusDef(g.tree_status).label, g.variety_name ?? (g.working_name ? null : 'Unbestimmte Sorte'),
      g.synonyms, g.working_name, g.is_main ? 'ja' : 'nein', g.crown_section, g.graft_year, statusDef(g.status).label, g.determined_at, g.determined_by,
      g.determination_method ? determinationMethodLabel(g.determination_method) : null, g.determination_count ?? null, g.determination_notes,
      g.bloom ? bloomLabel(g.bloom) : null, g.ploidy ? ploidyLabel(g.ploidy) : null, g.planting_year ?? null, g.stem_form ? stemFormLabel(g.stem_form) : null,
      csvCoord(g.lat), csvCoord(g.lng), positionSourceLabel(g.position_source), num(g.gps_accuracy == null ? null : Math.round(g.gps_accuracy * 10) / 10),
    ]
      .map(csvCell)
      .join(';'),
  );
  return '﻿' + [header.join(';'), ...rows].join('\n');
}

const positionSourceLabel = (s: string | null | undefined) => (s === 'gps' ? 'GPS' : s === 'manual' ? 'manuell' : null);

// ───────────────────────── KML / GPX ─────────────────────────

/** Text für XML (Element-Inhalt und Attribute) escapen; Steuerzeichen entfernen (in XML 1.0 unzulässig). */
export function xmlEscape(v: unknown): string {
  return String(v ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const coord = (n: number) => String(Math.round(n * 1e7) / 1e7);

/** Anzeigename eines Baums für Placemarks/Wegpunkte: „12 · Boskoop“ bzw. Baum-ID. */
export function treeDisplayName(t: Pick<ExportTree, 'short_id' | 'label' | 'varieties'>): string {
  const head = t.label ? `${t.label}` : t.short_id;
  return t.varieties ? `${head} · ${t.varieties}` : head;
}

function treeDescriptionLines(t: ExportTree): string[] {
  const x = extraColumns(t);
  return [
    `Baum-ID: ${t.short_id}`,
    t.meadow_name ? `Fläche: ${t.meadow_name}` : '',
    `Obstart: ${x.obstart}`,
    t.varieties ? `Sorten: ${t.varieties}` : '',
    t.worst_status ? `Bestimmung: ${statusDef(t.worst_status).label}` : '',
    `Zustand: ${x.zustand}`,
    t.planting_year ? `Pflanzjahr: ${t.planting_year_estimated ? 'ca. ' : ''}${t.planting_year}` : '',
    t.stem_form ? `Stammform: ${stemFormLabel(t.stem_form)}` : '',
    t.rootstock ? `Unterlage: ${t.rootstock}` : '',
    t.last_cut ? `Letzter Schnitt: ${formatDate(t.last_cut)}` : '',
    t.notes ? `Notizen: ${t.notes}` : '',
  ].filter(Boolean);
}

/** KML-Farbe (aabbggrr) aus #rrggbb. */
function kmlColor(hex: string, alpha = 'ff'): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return `${alpha}ffffff`;
  return `${alpha}${m[3]}${m[2]}${m[1]}`.toLowerCase();
}

const KML_STATUS_STYLES = ['unbestimmt', 'verdacht', 'gesichert', 'nicht_bestimmbar', 'saemling', 'unterlage'];

/**
 * KML (Google Earth, QGIS, kommunale GIS): Bäume als Placemarks (Name = Nummer
 * und Sorten, Farbe nach Bestimmungsstatus), Flächen als Polygone.
 */
export function buildKML(trees: ExportTree[], meadows: ExportMeadow[], title = 'PomoKat'): string {
  const styles = KML_STATUS_STYLES.map(
    (s) =>
      `<Style id="st-${s}"><IconStyle><color>${kmlColor(statusDef(s).color)}</color><scale>0.9</scale><Icon><href>https://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>`,
  );
  styles.push(`<Style id="flaeche"><LineStyle><color>ff4ec1f2</color><width>2</width></LineStyle><PolyStyle><color>404ec1f2</color></PolyStyle></Style>`);
  const meadowMarks = meadows
    .filter((m) => m.polygon.length >= 3)
    .map((m) => {
      const ring = [...m.polygon, m.polygon[0]].map((p) => `${coord(p.lng)},${coord(p.lat)},0`).join(' ');
      const desc = [`Bäume: ${m.tree_count}`, m.notes ? `Notizen: ${m.notes}` : ''].filter(Boolean).join('\n');
      return `<Placemark><name>${xmlEscape(m.name)}</name><description>${xmlEscape(desc)}</description><styleUrl>#flaeche</styleUrl><Polygon><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`;
    });
  const treeMarks = trees
    .filter((t) => t.lat != null && t.lng != null)
    .map((t) => {
      const st = t.worst_status && KML_STATUS_STYLES.includes(t.worst_status) ? t.worst_status : 'unbestimmt';
      const data = [
        ['baum_id', t.short_id],
        ['nummer', t.label],
        ['flaeche', t.meadow_name],
        ['obstart', speciesLabel(t.species)],
        ['sorten', t.varieties],
        ['bestimmung', t.worst_status ? statusDef(t.worst_status).label : null],
        ['zustand', treeStatusDef(t.tree_status).label],
      ]
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => `<Data name="${k}"><value>${xmlEscape(v)}</value></Data>`)
        .join('');
      return `<Placemark><name>${xmlEscape(treeDisplayName(t))}</name><description>${xmlEscape(treeDescriptionLines(t).join('\n'))}</description><styleUrl>#st-${st}</styleUrl><ExtendedData>${data}</ExtendedData><Point><coordinates>${coord(t.lng!)},${coord(t.lat!)},0</coordinates></Point></Placemark>`;
    });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    `<Document><name>${xmlEscape(title)}</name>`,
    ...styles,
    meadowMarks.length ? `<Folder><name>Flächen</name>${meadowMarks.join('')}</Folder>` : '',
    `<Folder><name>Bäume</name>${treeMarks.join('')}</Folder>`,
    '</Document>',
    '</kml>',
  ]
    .filter(Boolean)
    .join('\n');
}

/** GPX 1.1 (Feld-GPS-Geräte, Garmin, OsmAnd): je Baum ein Wegpunkt. */
export function buildGPX(trees: ExportTree[], title = 'PomoKat'): string {
  const wpts = trees
    .filter((t) => t.lat != null && t.lng != null)
    .map(
      (t) =>
        `<wpt lat="${coord(t.lat!)}" lon="${coord(t.lng!)}"><name>${xmlEscape(treeDisplayName(t))}</name><desc>${xmlEscape(treeDescriptionLines(t).join('\n'))}</desc><type>${xmlEscape(speciesLabel(t.species))}</type></wpt>`,
    );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="PomoKat" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata><name>${xmlEscape(title)}</name><time>${new Date().toISOString()}</time></metadata>`,
    ...wpts,
    '</gpx>',
  ].join('\n');
}

// ───────────────────────── Maßnahmennachweis ─────────────────────────

export type ReportMeadow = {
  name: string;
  parcel?: string | null;
  funding_program?: string | null;
  contract_number?: string | null;
  managed_since?: string | null;
  tree_count?: number | null;
  area_m2?: number | null;
};

export type ReportLog = {
  date: string;
  type: LogType | string;
  tree_id: string;
  short_id: string;
  label: string | null;
  species?: string | null;
  varieties?: string | null;
  duration_min: number | null;
  kg: number | null;
  amount?: number | null;
  unit?: string | null;
  bonitur?: number | null;
  author: string | null;
  user_name?: string | null;
  notes: string | null;
};

export type ReportSummaryRow = { type: string; label: string; entries: number; trees: number; minutes: number; kg: number };

/** Zusammenfassung je Maßnahme (Einträge, Bäume, Stunden, Erntemenge). */
export function summarizeReport(logs: readonly ReportLog[]): ReportSummaryRow[] {
  const map = new Map<string, { entries: number; trees: Set<string>; minutes: number; kg: number }>();
  for (const l of logs) {
    const r = map.get(l.type) ?? { entries: 0, trees: new Set<string>(), minutes: 0, kg: 0 };
    r.entries++;
    r.trees.add(l.tree_id);
    r.minutes += l.duration_min ?? 0;
    r.kg += l.kg ?? 0;
    map.set(l.type, r);
  }
  return [...map.entries()]
    .map(([type, r]) => ({ type, label: logTypeDef(type as LogType).label, entries: r.entries, trees: r.trees.size, minutes: r.minutes, kg: Math.round(r.kg * 10) / 10 }))
    .sort((a, b) => a.label.localeCompare(b.label, 'de'));
}

/**
 * Maßnahmennachweis je Fläche und Zeitraum als CSV (für Förderanträge):
 * Kopf mit Flächenangaben, dann alle Einträge, dann die Summen je Maßnahme.
 */
export function buildMeadowReportCSV(meadow: ReportMeadow, logs: readonly ReportLog[], from: string | null, to: string | null): string {
  const line = (...cells: unknown[]) => cells.map(csvCell).join(';');
  const period = `${from ? formatDate(from) : 'Anfang'} – ${to ? formatDate(to) : 'heute'}`;
  const head = [
    line('Maßnahmennachweis', meadow.name),
    line('Zeitraum', period),
    meadow.parcel ? line('Gemarkung / Flurstück', meadow.parcel) : null,
    meadow.funding_program ? line('Förderprogramm', meadow.funding_program) : null,
    meadow.contract_number ? line('Vertragsnummer', meadow.contract_number) : null,
    meadow.managed_since ? line('Bewirtschaftung seit', meadow.managed_since.length >= 10 ? formatDate(meadow.managed_since) : meadow.managed_since) : null,
    meadow.tree_count != null ? line('Bäume (lebend)', meadow.tree_count) : null,
    meadow.area_m2 != null ? line('Fläche (m²)', Math.round(meadow.area_m2)) : null,
    '',
  ].filter((x): x is string => x != null);
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date) || (a.label ?? '').localeCompare(b.label ?? '', 'de', { numeric: true }));
  const table = [
    line('Datum', 'Maßnahme', 'Baum-ID', 'Nummer', 'Obstart', 'Sorten', 'Dauer (min)', 'Menge', 'Menge (kg)', 'Bonitur', 'Beteiligte', 'Notizen'),
    ...sorted.map((l) =>
      line(
        formatDate(l.date), logTypeDef(l.type as LogType).label, l.short_id, l.label, l.species ? speciesLabel(l.species) : null, l.varieties,
        l.duration_min, formatHarvest(l) || null, num(l.kg), l.bonitur ?? null, participantsOf(l).join(', ') || null, l.notes,
      ),
    ),
  ];
  const summary = summarizeReport(logs);
  const sum = [
    '',
    line('Summe je Maßnahme', 'Einträge', 'Bäume', 'Stunden', 'Menge (kg)'),
    ...summary.map((r) => line(r.label, r.entries, r.trees, num(Math.round((r.minutes / 60) * 10) / 10), r.kg ? num(r.kg) : null)),
  ];
  return '﻿' + [...head, ...table, ...sum].join('\n');
}

/** Datum für Dateinamen (lokales Datum, nicht UTC). */
export const exportStamp = (d = new Date()) => toIsoDate(d);
