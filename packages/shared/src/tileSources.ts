/**
 * Luftbild-/Kartenquellen. Für Streuobstwiesen sind amtliche Digitale
 * Orthophotos (DOP, 10–40 cm/Pixel) ideal – viele Bundesländer stellen sie als
 * Open Data per WMS bereit. Eigene Quellen werden sowohl als XYZ-Vorlage
 * ({z}/{x}/{y}) als auch als WMS-Dienst (HTTPS-URL mit LAYERS=… oder {bbox})
 * unterstützt.
 */
export type TileSource = {
  id: string;
  name: string;
  /** Kurzes Kürzel für kompakte Umschalter (z. B. „NRW“, „BW“, „WMS“). */
  shortName?: string;
  description: string;
  kind: 'xyz' | 'wms';
  url: string;
  layers?: string;
  format?: 'image/jpeg' | 'image/png';
  version?: '1.3.0' | '1.1.1';
  /** true, wenn `url` bereits einen {bbox}- bzw. {bbox-epsg-3857}-Platzhalter enthält. */
  bboxTemplate?: boolean;
  attribution: string;
  maxNativeZoom: number;
  /** Bulk-Download für Offline-Gebiete erlaubt (Nutzungsbedingungen der Quelle). */
  allowBulkDownload: boolean;
  /** Ungefährer Mittelpunkt der Abdeckung (für den ersten Start ohne eigene Daten). */
  center?: { lat: number; lng: number; zoom: number };
};

export const TILE_SOURCES: TileSource[] = [
  {
    id: 'esri',
    name: 'Esri World Imagery',
    shortName: 'Esri',
    description: 'Weltweites Luftbild, gute Schärfe in den meisten Regionen.',
    kind: 'xyz',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Luftbild © Esri, Maxar, Earthstar Geographics',
    maxNativeZoom: 19,
    allowBulkDownload: false,
  },
  {
    id: 'bw_dop',
    name: 'DOP20 Baden-Württemberg',
    shortName: 'BW',
    description: 'Amtliches Orthophoto Baden-Württemberg (20 cm), Open Data.',
    kind: 'wms',
    url: 'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C',
    layers: 'IMAGES_DOP_20_RGB',
    attribution: '© LGL-BW (dl-de/by-2-0)',
    maxNativeZoom: 20,
    allowBulkDownload: true,
    center: { lat: 48.6616, lng: 9.3501, zoom: 13 },
  },
  {
    id: 'by_dop',
    name: 'DOP40 Bayern',
    shortName: 'BY',
    description: 'Amtliches Orthophoto Bayern (40 cm), Open Data.',
    kind: 'wms',
    url: 'https://geoservices.bayern.de/od/wms/dop/v1/dop40',
    layers: 'by_dop40c',
    attribution: '© Bayerische Vermessungsverwaltung (CC BY 4.0)',
    maxNativeZoom: 19,
    allowBulkDownload: true,
    center: { lat: 48.7904, lng: 11.4979, zoom: 13 },
  },
  {
    id: 'bb_dop',
    name: 'DOP20 Brandenburg',
    shortName: 'BB',
    description: 'Amtliches Orthophoto Brandenburg/Berlin (20 cm), Open Data.',
    kind: 'wms',
    url: 'https://isk.geobasis-bb.de/mapproxy/dop20c/service/wms',
    layers: 'bebb_dop20c',
    attribution: '© GeoBasis-DE/LGB (dl-de/by-2-0)',
    maxNativeZoom: 20,
    allowBulkDownload: true,
    center: { lat: 52.4085, lng: 13.0626, zoom: 13 },
  },
  {
    id: 'he_dop',
    name: 'DOP20 Hessen',
    shortName: 'HE',
    description: 'Amtliches Orthophoto Hessen (20 cm), Open Data.',
    kind: 'wms',
    url: 'https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows',
    layers: 'he_dop20_rgb',
    attribution: '© HVBG Hessen (dl-de/zero-2-0)',
    maxNativeZoom: 20,
    allowBulkDownload: true,
    center: { lat: 50.6521, lng: 9.1624, zoom: 13 },
  },
  {
    id: 'ni_dop',
    name: 'DOP20 Niedersachsen',
    shortName: 'NI',
    description: 'Amtliches Orthophoto Niedersachsen (20 cm), Open Data.',
    kind: 'wms',
    url: 'https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms',
    layers: 'ni_dop20',
    attribution: '© LGLN Niedersachsen (CC BY 4.0)',
    maxNativeZoom: 20,
    allowBulkDownload: true,
    center: { lat: 52.6367, lng: 9.8451, zoom: 13 },
  },
  {
    id: 'nrw_dop',
    name: 'DOP Nordrhein-Westfalen',
    shortName: 'NRW',
    description: 'Amtliches Orthophoto NRW (10 cm), Open Data.',
    kind: 'wms',
    url: 'https://www.wms.nrw.de/geobasis/wms_nw_dop',
    layers: 'nw_dop_rgb',
    attribution: '© Geobasis NRW (dl-de/zero-2-0)',
    maxNativeZoom: 21,
    allowBulkDownload: true,
    center: { lat: 51.4332, lng: 7.6616, zoom: 13 },
  },
  {
    id: 'rlp_dop',
    name: 'DOP20 Rheinland-Pfalz',
    shortName: 'RLP',
    description: 'Amtliches Orthophoto Rheinland-Pfalz (20 cm), Open Data.',
    kind: 'wms',
    url: 'https://geo4.service24.rlp.de/wms/rp_dop20.fcgi',
    layers: 'rp_dop20',
    attribution: '© GeoBasis-DE / LVermGeoRP (dl-de/by-2-0)',
    maxNativeZoom: 20,
    allowBulkDownload: true,
    center: { lat: 49.9129, lng: 7.4496, zoom: 13 },
  },
  {
    id: 'sn_dop',
    name: 'DOP20 Sachsen',
    shortName: 'SN',
    description: 'Amtliches Orthophoto Sachsen (20 cm), Open Data.',
    kind: 'wms',
    url: 'https://geodienste.sachsen.de/wms_geosn_dop-rgb/guest',
    layers: 'sn_dop_020',
    attribution: '© GeoSN (dl-de/by-2-0)',
    maxNativeZoom: 20,
    allowBulkDownload: true,
    center: { lat: 51.1045, lng: 13.2017, zoom: 13 },
  },
  {
    id: 'th_dop',
    name: 'DOP20 Thüringen',
    shortName: 'TH',
    description: 'Amtliches Orthophoto Thüringen (20 cm), Open Data.',
    kind: 'wms',
    url: 'https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP',
    layers: 'th_dop',
    attribution: '© GDI-Th (CC BY 4.0)',
    maxNativeZoom: 20,
    allowBulkDownload: true,
    center: { lat: 50.9014, lng: 11.0348, zoom: 13 },
  },
  {
    id: 'osm',
    name: 'OpenStreetMap',
    shortName: 'OSM',
    description: 'Straßenkarte – hilfreich zur Orientierung.',
    kind: 'xyz',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap-Mitwirkende',
    maxNativeZoom: 19,
    allowBulkDownload: false,
  },
];

/** Amtliche Open-Data-DOPs der Bundesländer. */
export const STATE_DOP_SOURCES: TileSource[] = TILE_SOURCES.filter((s) => s.id.endsWith('_dop'));

const OGC_PARAMS = new Set([
  'service',
  'version',
  'request',
  'layers',
  'styles',
  'crs',
  'srs',
  'width',
  'height',
  'bbox',
  'format',
  'transparent',
]);

export type ParsedCustomWms = {
  baseUrl: string;
  layers: string;
  format: 'image/jpeg' | 'image/png';
  version: '1.3.0' | '1.1.1';
  bboxTemplate?: boolean;
};

/** Eigene XYZ-Vorlage: https:// und Platzhalter {z}, {x}, {y}. */
export function isValidXyzTemplate(url: string): boolean {
  const u = url.trim();
  if (u.length > 500 || /\s/.test(u)) return false;
  return /^https:\/\/.+\{z\}.+\{x\}.+\{y\}/i.test(u) || /^https:\/\/.+\{z\}.+\{y\}.+\{x\}/i.test(u);
}

function splitHttpsUrl(u: string): { basePath: string; queryPairs: [string, string][] } | null {
  const noHash = u.split('#')[0];
  const m = /^(https:\/\/[^/?#]+(?:\/[^?#]*)?)(?:\?(.*))?$/i.exec(noHash);
  if (!m) return null;
  const basePath = m[1];
  const rawQuery = m[2] ?? '';
  const queryPairs: [string, string][] = [];
  if (rawQuery) {
    for (const part of rawQuery.split('&')) {
      if (!part) continue;
      const eq = part.indexOf('=');
      const rawK = eq >= 0 ? part.slice(0, eq) : part;
      const rawV = eq >= 0 ? part.slice(eq + 1) : '';
      try {
        const k = decodeURIComponent(rawK.replace(/\+/g, ' '));
        const v = decodeURIComponent(rawV.replace(/\+/g, ' '));
        queryPairs.push([k, v]);
      } catch {
        queryPairs.push([rawK, rawV]);
      }
    }
  }
  return { basePath, queryPairs };
}

function serializeQueryPairs(pairs: [string, string][]): string {
  return pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

/**
 * Prüft und zerlegt eine eigene WMS-URL. Akzeptiert:
 * 1. Kanonische oder eingefügte GetMap-URLs mit `LAYERS=…` (z. B. `https://example.org/wms?LAYERS=dop20`)
 * 2. WMS-Vorlagen mit `{bbox}` oder `{bbox-epsg-3857}` (z. B. aus JOSM/QGIS).
 */
export function parseCustomWmsUrl(url: string): ParsedCustomWms | null {
  const u = url.trim();
  if (!u || u.length > 500 || /\s/.test(u) || !/^https:\/\/[^/?#]+/i.test(u)) return null;
  if (isValidXyzTemplate(u)) return null;

  if (/\{bbox(?:-epsg-3857)?\}/i.test(u)) {
    return {
      baseUrl: u,
      layers: '',
      format: /format=image%2Fpng|format=image\/png/i.test(u) ? 'image/png' : 'image/jpeg',
      version: /version=1\.1\.1/i.test(u) ? '1.1.1' : '1.3.0',
      bboxTemplate: true,
    };
  }

  const parsed = splitHttpsUrl(u);
  if (!parsed) return null;

  let layers = '';
  let format: 'image/jpeg' | 'image/png' = 'image/jpeg';
  let version: '1.3.0' | '1.1.1' = '1.3.0';
  const kept: [string, string][] = [];

  for (const [k, v] of parsed.queryPairs) {
    const low = k.toLowerCase();
    if (low === 'layers') layers = v.trim();
    else if (low === 'format' && v.toLowerCase().includes('png')) format = 'image/png';
    else if (low === 'version' && v.trim() === '1.1.1') version = '1.1.1';
    else if (!OGC_PARAMS.has(low)) kept.push([k, v]);
  }

  if (!layers) return null;
  const qs = serializeQueryPairs(kept);
  const baseUrl = `${parsed.basePath}${qs ? `?${qs}` : ''}`;
  return { baseUrl, layers, format, version };
}

/**
 * Hilfsfunktion für Formulare: Trennt eine eingefügte WMS-URL (z. B. GetCapabilities
 * oder GetMap) in die bereinigte Dienst-Basis-URL, etwaige `LAYERS` und das Bildformat.
 */
export function splitCustomWmsInput(rawUrl: string): { baseUrl: string; layers: string; format: 'image/jpeg' | 'image/png' } {
  const u = rawUrl.trim();
  const wms = parseCustomWmsUrl(u);
  if (wms && !wms.bboxTemplate) {
    return { baseUrl: wms.baseUrl, layers: wms.layers, format: wms.format };
  }
  const parsed = splitHttpsUrl(u);
  if (parsed) {
    const kept: [string, string][] = [];
    let layers = '';
    let format: 'image/jpeg' | 'image/png' = 'image/jpeg';
    for (const [k, v] of parsed.queryPairs) {
      const low = k.toLowerCase();
      if (low === 'layers') layers = v.trim();
      else if (low === 'format' && v.toLowerCase().includes('png')) format = 'image/png';
      else if (!OGC_PARAMS.has(low)) kept.push([k, v]);
    }
    const qs = serializeQueryPairs(kept);
    return { baseUrl: `${parsed.basePath}${qs ? `?${qs}` : ''}`, layers, format };
  }
  return { baseUrl: u, layers: '', format: 'image/jpeg' };
}

/** Erzeugt aus Dienst-Basis-URL und Layer-Namen eine kanonische `customTileUrl` für WMS. */
export function buildCustomWmsUrl(baseUrl: string, layers: string, format: 'image/jpeg' | 'image/png' = 'image/jpeg'): string {
  const clean = splitCustomWmsInput(baseUrl);
  const base = clean.baseUrl.trim().replace(/[?&]+$/, '');
  const l = layers.trim();
  if (!base || !l) return '';
  const sep = base.includes('?') ? '&' : '?';
  const fmt = format === 'image/png' ? '&FORMAT=image/png' : '';
  return `${base}${sep}LAYERS=${encodeURIComponent(l)}${fmt}`;
}

/**
 * Eigene Kartenquelle prüfen (gleiche Regel in App und Web):
 * Gültig ist entweder eine HTTPS-XYZ-Vorlage mit {z}/{x}/{y} oder eine HTTPS-WMS-URL
 * mit `LAYERS=…` bzw. `{bbox}`.
 */
export function isValidTileTemplate(url: string): boolean {
  return isValidXyzTemplate(url) || parseCustomWmsUrl(url) !== null;
}

/** Stabiler Kurz-Hash (FNV-1a, 32 Bit) – z. B. für Cache-Verzeichnisse je URL. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function resolveTileSource(id: string, customUrl: string): TileSource {
  const trimmed = customUrl.trim();
  if (id === 'custom' && trimmed) {
    const wms = parseCustomWmsUrl(trimmed);
    if (wms) {
      const cacheKey = wms.bboxTemplate ? wms.baseUrl : `${wms.baseUrl}|${wms.layers}|${wms.format}|${wms.version}`;
      return {
        id: `custom-${fnv1a(cacheKey)}`,
        name: 'Eigene WMS-Quelle',
        shortName: 'WMS',
        description: wms.layers ? `${wms.baseUrl} (${wms.layers})` : trimmed,
        kind: 'wms',
        url: wms.baseUrl,
        layers: wms.layers,
        format: wms.format,
        version: wms.version,
        bboxTemplate: wms.bboxTemplate,
        attribution: 'Eigene WMS-Quelle',
        maxNativeZoom: 20,
        allowBulkDownload: true,
      };
    }
    if (isValidXyzTemplate(trimmed)) {
      return {
        // eigene ID je URL, damit der Kachel-Cache verschiedene Vorlagen trennt
        id: `custom-${fnv1a(trimmed)}`,
        name: 'Eigene Quelle',
        shortName: 'XYZ',
        description: trimmed,
        kind: 'xyz',
        url: trimmed,
        attribution: 'Eigene Kachelquelle',
        maxNativeZoom: 20,
        allowBulkDownload: true,
      };
    }
  }
  return TILE_SOURCES.find((s) => s.id === id) ?? TILE_SOURCES[0];
}

const ORIGIN = 20037508.342789244;

/** URL einer Kachel z/x/y – für XYZ direkt, für WMS über die BBOX in EPSG:3857. */
export function tileUrl(src: TileSource, z: number, x: number, y: number): string {
  if (src.kind === 'xyz') {
    return src.url
      .replace(/\{z\}/gi, String(z))
      .replace(/\{x\}/gi, String(x))
      .replace(/\{y\}/gi, String(y));
  }
  const size = (2 * ORIGIN) / 2 ** z;
  const minX = -ORIGIN + x * size;
  const maxY = ORIGIN - y * size;
  const bbox = [minX, maxY - size, minX + size, maxY].map((n) => n.toFixed(3)).join(',');
  if (src.bboxTemplate) {
    return src.url.replace(/\{bbox(?:-epsg-3857)?\}/gi, bbox);
  }
  const sep = src.url.includes('?') ? '&' : '?';
  const version = src.version ?? '1.3.0';
  const crsParam = version === '1.1.1' ? 'SRS=EPSG:3857' : 'CRS=EPSG:3857';
  const format = src.format ?? 'image/jpeg';
  const transparent = format === 'image/png' ? 'TRUE' : 'FALSE';
  return (
    `${src.url}${sep}SERVICE=WMS&VERSION=${version}&REQUEST=GetMap&FORMAT=${encodeURIComponent(format)}&TRANSPARENT=${transparent}` +
    `&LAYERS=${encodeURIComponent(src.layers ?? '')}&STYLES=&${crsParam}&WIDTH=256&HEIGHT=256&BBOX=${bbox}`
  );
}
