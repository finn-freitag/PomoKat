/**
 * Luftbild-/Kartenquellen. Für Streuobstwiesen sind amtliche Digitale
 * Orthophotos (DOP, 20–40 cm/Pixel) ideal – viele Bundesländer stellen sie als
 * Open Data per WMS bereit. Weitere Quellen lassen sich hier einfach ergänzen.
 */
export type TileSource = {
  id: string;
  name: string;
  description: string;
  kind: 'xyz' | 'wms';
  url: string;
  layers?: string;
  attribution: string;
  maxNativeZoom: number;
  /** Bulk-Download für Offline-Gebiete erlaubt (Nutzungsbedingungen der Quelle). */
  allowBulkDownload: boolean;
};

export const TILE_SOURCES: TileSource[] = [
  {
    id: 'esri',
    name: 'Esri World Imagery',
    description: 'Weltweites Luftbild, gute Schärfe in den meisten Regionen.',
    kind: 'xyz',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Luftbild © Esri, Maxar, Earthstar Geographics',
    maxNativeZoom: 19,
    allowBulkDownload: false,
  },
  {
    id: 'nrw_dop',
    name: 'DOP Nordrhein-Westfalen',
    description: 'Amtliches Orthophoto NRW (10 cm), Open Data.',
    kind: 'wms',
    url: 'https://www.wms.nrw.de/geobasis/wms_nw_dop',
    layers: 'nw_dop_rgb',
    attribution: '© Geobasis NRW (dl-de/zero-2-0)',
    maxNativeZoom: 21,
    allowBulkDownload: true,
  },
  {
    id: 'by_dop',
    name: 'DOP40 Bayern',
    description: 'Amtliches Orthophoto Bayern (40 cm), Open Data.',
    kind: 'wms',
    url: 'https://geoservices.bayern.de/od/wms/dop/v1/dop40',
    layers: 'by_dop40c',
    attribution: '© Bayerische Vermessungsverwaltung (CC BY 4.0)',
    maxNativeZoom: 19,
    allowBulkDownload: true,
  },
  {
    id: 'osm',
    name: 'OpenStreetMap',
    description: 'Straßenkarte – hilfreich zur Orientierung.',
    kind: 'xyz',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap-Mitwirkende',
    maxNativeZoom: 19,
    allowBulkDownload: false,
  },
];

/** Eigene XYZ-Vorlage: https:// und Platzhalter {z}, {x}, {y} (gleiche Regel in App und Web). */
export function isValidTileTemplate(url: string): boolean {
  const u = url.trim();
  if (u.length > 500 || /\s/.test(u)) return false;
  return /^https:\/\/.+\{z\}.+\{x\}.+\{y\}/.test(u) || /^https:\/\/.+\{z\}.+\{y\}.+\{x\}/.test(u);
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
  if (id === 'custom' && customUrl.trim()) {
    return {
      // eigene ID je URL, damit der Kachel-Cache verschiedene Vorlagen trennt
      id: `custom-${fnv1a(customUrl.trim())}`,
      name: 'Eigene Quelle',
      description: customUrl,
      kind: 'xyz',
      url: customUrl.trim(),
      attribution: 'Eigene Kachelquelle',
      maxNativeZoom: 20,
      allowBulkDownload: true,
    };
  }
  return TILE_SOURCES.find((s) => s.id === id) ?? TILE_SOURCES[0];
}

const ORIGIN = 20037508.342789244;

/** URL einer Kachel z/x/y – für XYZ direkt, für WMS über die BBOX in EPSG:3857. */
export function tileUrl(src: TileSource, z: number, x: number, y: number): string {
  if (src.kind === 'xyz') {
    return src.url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
  }
  const size = (2 * ORIGIN) / 2 ** z;
  const minX = -ORIGIN + x * size;
  const maxY = ORIGIN - y * size;
  const bbox = [minX, maxY - size, minX + size, maxY].map((n) => n.toFixed(3)).join(',');
  const sep = src.url.includes('?') ? '&' : '?';
  return (
    `${src.url}${sep}SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&FORMAT=image/jpeg&TRANSPARENT=FALSE` +
    `&LAYERS=${encodeURIComponent(src.layers ?? '')}&STYLES=&CRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX=${bbox}`
  );
}
