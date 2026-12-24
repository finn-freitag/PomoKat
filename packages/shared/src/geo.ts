export type LatLng = { lat: number; lng: number };

const R = 6378137; // WGS84-Radius in Metern

const rad = (d: number) => (d * Math.PI) / 180;

/** Fläche eines Polygons auf der Kugel in m². */
export function polygonArea(points: LatLng[]): number {
  if (points.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    area += rad(p2.lng - p1.lng) * (2 + Math.sin(rad(p1.lat)) + Math.sin(rad(p2.lat)));
  }
  return Math.abs((area * R * R) / 2);
}

export function formatArea(m2: number): string {
  if (m2 >= 10000) return `${(m2 / 10000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} ha`;
  return `${Math.round(m2).toLocaleString('de-DE')} m²`;
}

export function distance(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function centroid(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  const s = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), { lat: 0, lng: 0 });
  return { lat: s.lat / points.length, lng: s.lng / points.length };
}

/** Punkt-in-Polygon (Ray Casting) – für automatische Zuordnung Baum → Wiese. */
export function pointInPolygon(p: LatLng, poly: LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].lng, yi = poly[i].lat;
    const xj = poly[j].lng, yj = poly[j].lat;
    if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Slippy-Map-Kachelnummern für Offline-Download. */
export function lngToTileX(lng: number, z: number) {
  return Math.floor(((lng + 180) / 360) * 2 ** z);
}
export function latToTileY(lat: number, z: number) {
  const r = rad(lat);
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}

// ───────────────────────── Kompass / Blickrichtung ─────────────────────────

const CARDINALS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'] as const;
export type CardinalDirection = (typeof CARDINALS)[number];

/** Winkel auf [0, 360) normieren. */
export function normalizeHeading(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Glättet Kompass-Winkel über den kürzesten Kreisbogen (damit z. B. 358° → 2°
 * sauber über 0° gleitet statt rückwärts über 180° zu springen).
 */
export function smoothHeading(prev: number | null, next: number, alpha = 0.25): number {
  const n = normalizeHeading(next);
  if (prev == null || !Number.isFinite(prev)) return n;
  const p = normalizeHeading(prev);
  let delta = n - p;
  if (delta > 180) delta -= 360;
  else if (delta < -180) delta += 360;
  return normalizeHeading(p + delta * alpha);
}

/** Himmelsrichtung (8er-Kompassrose: N, NO, O, SO, S, SW, W, NW). */
export function cardinalDirection(deg: number): CardinalDirection {
  const idx = Math.round(normalizeHeading(deg) / 45) % 8;
  return CARDINALS[idx];
}

/** Lesbare Kompassanzeige, z. B. „NO 42°“. */
export function formatHeading(deg: number): string {
  const norm = Math.round(normalizeHeading(deg)) % 360;
  return `${cardinalDirection(norm)} ${norm}°`;
}

/** Entfernung lesbar formatieren (z. B. „14 m“ oder „1,3 km“). */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '–';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}
