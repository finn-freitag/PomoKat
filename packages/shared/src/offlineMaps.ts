import { distance, latToTileY, lngToTileX, type LatLng } from './geo';

export type Bounds = { north: number; south: number; east: number; west: number };

export type TileCoord = { z: number; x: number; y: number };

export type OfflineRegionSpec = {
  source_id: string;
  north: number;
  south: number;
  east: number;
  west: number;
  min_zoom: number;
  max_zoom: number;
  tile_count?: number;
  cached_count?: number;
};

export type ZoomPresetId = 'uebersicht' | 'standard' | 'detail';

export type ZoomPreset = {
  id: ZoomPresetId;
  label: string;
  description: string;
  minZoom: number;
  maxZoom: number;
};

export const ZOOM_PRESETS: ZoomPreset[] = [
  { id: 'uebersicht', label: 'Übersicht', description: 'Weite Umgebung & Wege', minZoom: 13, maxZoom: 17 },
  { id: 'standard', label: 'Standard', description: 'Bäume & Flächen', minZoom: 14, maxZoom: 19 },
  { id: 'detail', label: 'Detail', description: 'Höchste Schärfe', minZoom: 15, maxZoom: 21 },
];

/** Sicherheitsgrenze pro Offline-Gebiet, damit Downloads handhabbar bleiben. */
export const MAX_OFFLINE_TILES = 6000;

/** Geschätzte Durchschnittsgröße einer Luftbild-Kachel (~30 KB). */
export const AVG_TILE_BYTES = 30 * 1024;

const EARTH_RADIUS_M = 6378137;
const MAX_MERCATOR_LAT = 85.05112878;

const clampLat = (lat: number) => Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
const clampLng = (lng: number) => Math.max(-180, Math.min(180, lng));

const latToMercY = (lat: number) => {
  const rad = (clampLat(lat) * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
};

const mercYToLat = (y: number) => {
  const rad = 2 * Math.atan(Math.exp(y)) - Math.PI / 2;
  return clampLat((rad * 180) / Math.PI);
};

export function normalizeBounds(b: Bounds): Bounds {
  const north = clampLat(Math.max(b.north, b.south));
  const south = clampLat(Math.min(b.north, b.south));
  const east = clampLng(Math.max(b.east, b.west));
  const west = clampLng(Math.min(b.east, b.west));
  return { north, south, east, west };
}

/** Zoom-Bereich einer Detailstufe, begrenzt auf maxNativeZoom der gewählten Quelle. */
export function resolveZoomRange(presetId: ZoomPresetId, maxNativeZoom: number): { minZoom: number; maxZoom: number } {
  const preset = ZOOM_PRESETS.find((p) => p.id === presetId) ?? ZOOM_PRESETS[1];
  const maxZoom = Math.max(0, Math.min(preset.maxZoom, maxNativeZoom));
  const minZoom = Math.min(preset.minZoom, maxZoom);
  return { minZoom, maxZoom };
}

export function estimateBytes(tileCount: number): number {
  return Math.max(0, Math.round(tileCount)) * AVG_TILE_BYTES;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0,0 MB';
  if (bytes < 100 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} GB`;
  return `${mb.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}

/** Kachel-Indizes (x0..x1, y0..y1) für eine Zoomstufe innerhalb der Bounds. */
export function tileRangeForZoom(b: Bounds, z: number): { x0: number; x1: number; y0: number; y1: number } {
  const nb = normalizeBounds(b);
  const maxIdx = Math.max(0, 2 ** z - 1);
  const clampIdx = (n: number) => Math.max(0, Math.min(maxIdx, n));
  const x0 = clampIdx(lngToTileX(nb.west, z));
  const x1 = clampIdx(lngToTileX(nb.east, z));
  const y0 = clampIdx(latToTileY(nb.north, z));
  const y1 = clampIdx(latToTileY(nb.south, z));
  return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) };
}

/** Schnelle Kachelzählung ohne Array-Allokation (auch bei großen Ausschnitten sicher). */
export function countTilesInBounds(b: Bounds, minZ: number, maxZ: number): number {
  if (maxZ < minZ) return 0;
  let total = 0;
  for (let z = minZ; z <= maxZ; z++) {
    const { x0, x1, y0, y1 } = tileRangeForZoom(b, z);
    total += (x1 - x0 + 1) * (y1 - y0 + 1);
  }
  return total;
}

/** Liste aller Kachelkoordinaten (z/x/y) innerhalb der Bounds. */
export function tilesInBounds(b: Bounds, minZ: number, maxZ: number): TileCoord[] {
  if (maxZ < minZ) return [];
  const tiles: TileCoord[] = [];
  for (let z = minZ; z <= maxZ; z++) {
    const { x0, x1, y0, y1 } = tileRangeForZoom(b, z);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) tiles.push({ z, x, y });
    }
  }
  return tiles;
}

/** Erweitert Bounds in alle vier Richtungen um `marginMeters` (z. B. 100 m Puffer um eine Wiese). */
export function expandBoundsByMeters(bounds: Bounds, marginMeters: number): Bounds {
  const nb = normalizeBounds(bounds);
  if (marginMeters <= 0) return nb;
  const dLat = (marginMeters / EARTH_RADIUS_M) * (180 / Math.PI);
  const midLat = (nb.north + nb.south) / 2;
  const cosLat = Math.max(0.01, Math.cos((midLat * Math.PI) / 180));
  const dLng = dLat / cosLat;
  return {
    north: clampLat(nb.north + dLat),
    south: clampLat(nb.south - dLat),
    east: clampLng(nb.east + dLng),
    west: clampLng(nb.west - dLng),
  };
}

/** Berechnet umschließende Bounds aus Punkten, optional mit Puffer in Metern. */
export function boundsFromPoints(points: LatLng[], marginMeters = 0): Bounds | null {
  if (!points.length) return null;
  let north = -Infinity,
    south = Infinity,
    east = -Infinity,
    west = Infinity;
  for (const p of points) {
    if (p.lat > north) north = p.lat;
    if (p.lat < south) south = p.lat;
    if (p.lng > east) east = p.lng;
    if (p.lng < west) west = p.lng;
  }
  const base = normalizeBounds({ north, south, east, west });
  return marginMeters > 0 ? expandBoundsByMeters(base, marginMeters) : base;
}

/** Die vier Eckpunkte eines Rechtecks (z. B. für map.fit). */
export function boundsCorners(b: Bounds): LatLng[] {
  return [
    { lat: b.north, lng: b.west },
    { lat: b.north, lng: b.east },
    { lat: b.south, lng: b.east },
    { lat: b.south, lng: b.west },
  ];
}

/**
 * Berechnet den exakten inneren Ausschnitt (in Web-Mercator-Projektion) für
 * einen zentrierten Auswahlrahmen mit anteiligen Rändern `insetXFraction` / `insetYFraction`.
 */
export function insetBounds(bounds: Bounds, insetXFraction: number, insetYFraction: number): Bounds {
  const nb = normalizeBounds(bounds);
  const fx = Math.max(0, Math.min(0.45, insetXFraction));
  const fy = Math.max(0, Math.min(0.45, insetYFraction));
  const yN = latToMercY(nb.north);
  const yS = latToMercY(nb.south);
  const dY = yN - yS;
  const dLng = nb.east - nb.west;
  return {
    north: mercYToLat(yN - dY * fy),
    south: mercYToLat(yS + dY * fy),
    west: clampLng(nb.west + dLng * fx),
    east: clampLng(nb.east - dLng * fx),
  };
}

/**
 * Umkehrfunktion zu `insetBounds`: berechnet den benötigten sichtbaren Kartenausschnitt,
 * damit `inner` genau im Auswahlrahmen landet.
 */
export function outerBoundsForInset(inner: Bounds, insetXFraction: number, insetYFraction: number): Bounds {
  const nb = normalizeBounds(inner);
  const fx = Math.max(0, Math.min(0.45, insetXFraction));
  const fy = Math.max(0, Math.min(0.45, insetYFraction));
  const scaleX = fx / (1 - 2 * fx);
  const scaleY = fy / (1 - 2 * fy);
  const yN = latToMercY(nb.north);
  const yS = latToMercY(nb.south);
  const dY = yN - yS;
  const dLng = nb.east - nb.west;
  return {
    north: mercYToLat(yN + dY * scaleY),
    south: mercYToLat(yS - dY * scaleY),
    west: clampLng(nb.west - dLng * scaleX),
    east: clampLng(nb.east + dLng * scaleX),
  };
}

/** Breite und Höhe eines Rechtecks in Metern (gemessen durch die Mitte). */
export function boundsDimensionsMeters(bounds: Bounds): { widthM: number; heightM: number } {
  const nb = normalizeBounds(bounds);
  const midLat = (nb.north + nb.south) / 2;
  const midLng = (nb.east + nb.west) / 2;
  const widthM = distance({ lat: midLat, lng: nb.west }, { lat: midLat, lng: nb.east });
  const heightM = distance({ lat: nb.south, lng: midLng }, { lat: nb.north, lng: midLng });
  return { widthM, heightM };
}

function fmtLen(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`;
  return `${Math.round(meters)} m`;
}

export function formatDimensions(bounds: Bounds): string {
  const { widthM, heightM } = boundsDimensionsMeters(bounds);
  return `${fmtLen(widthM)} × ${fmtLen(heightM)}`;
}

export function boundsContainsPoint(bounds: Bounds, p: LatLng): boolean {
  return p.lat >= bounds.south && p.lat <= bounds.north && p.lng >= bounds.west && p.lng <= bounds.east;
}

export function boundsContainsPolygon(bounds: Bounds, points: LatLng[]): boolean {
  return points.length > 0 && points.every((p) => boundsContainsPoint(bounds, p));
}

export function isRegionComplete(region: Pick<OfflineRegionSpec, 'tile_count' | 'cached_count'>): boolean {
  return (region.tile_count ?? 0) > 0 && (region.cached_count ?? 0) >= (region.tile_count ?? 0);
}

/**
 * Findet ein Offline-Gebiet für die angegebene Kachelquelle, das das Polygon
 * vollständig abdeckt (bevorzugt vollständig geladene Gebiete).
 */
export function findCoveringRegion<T extends OfflineRegionSpec>(polygon: LatLng[], regions: T[], sourceId: string): T | null {
  if (!polygon.length) return null;
  const matches = regions.filter((r) => r.source_id === sourceId && boundsContainsPolygon(r, polygon));
  if (!matches.length) return null;
  return matches.find((r) => isRegionComplete(r)) ?? matches[0];
}

/** Prüft, ob eine Fläche durch ein Offline-Gebiet der aktiven Quelle abgedeckt ist. */
export function isMeadowCoveredByRegions(polygon: LatLng[], regions: OfflineRegionSpec[], sourceId: string, requireComplete = true): boolean {
  const match = findCoveringRegion(polygon, regions, sourceId);
  if (!match) return false;
  return requireComplete ? isRegionComplete(match) : true;
}

/** Prüft, ob eine einzelne Kachel (z/x/y) noch von einem der übergebenen Gebiete benötigt wird. */
export function isTileCoveredByBounds(
  z: number,
  x: number,
  y: number,
  regions: Pick<OfflineRegionSpec, 'north' | 'south' | 'east' | 'west' | 'min_zoom' | 'max_zoom'>[],
): boolean {
  for (const r of regions) {
    if (z < r.min_zoom || z > r.max_zoom) continue;
    const { x0, x1, y0, y1 } = tileRangeForZoom(r, z);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
  }
  return false;
}
