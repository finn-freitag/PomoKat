import { DEFAULT_VISIBILITY } from './constants';
import { centroid, type LatLng } from './geo';
import type { PositionVisibility, PublicVisibility, VisibilityOverride } from './types';

/**
 * Vererbung der Sichtbarkeit: Konto → Fläche → Baum.
 * Jede Ebene kann einzelne Schlüssel überschreiben; null/fehlend = erben.
 */
export function resolveVisibility(...levels: (VisibilityOverride | undefined)[]): PublicVisibility {
  const out: PublicVisibility = { ...DEFAULT_VISIBILITY };
  for (const level of levels) {
    if (!level) continue;
    for (const [k, v] of Object.entries(level)) {
      if (v === undefined || v === null || !(k in out)) continue;
      if (k === 'position') {
        if (v === 'exact' || v === 'approx' || v === 'hidden') out.position = v;
      } else if (typeof v === 'boolean') {
        (out as Record<string, unknown>)[k] = v;
      }
    }
  }
  return out;
}

/** Bereinigt eine Überschreibung aus unsicherer Quelle (z. B. API-Eingabe). */
export function sanitizeVisibility(input: unknown): VisibilityOverride {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) return null;
  const out: Partial<PublicVisibility> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (!(k in DEFAULT_VISIBILITY)) continue;
    if (k === 'position') {
      if (v === 'exact' || v === 'approx' || v === 'hidden') out.position = v;
    } else if (typeof v === 'boolean') {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}

/** Selbstpflücken: Baum (null = erben) → Fläche (Standard aus). */
export function resolveSelfPick(meadowSelfPick: number | null | undefined, treeSelfPick: number | null | undefined): boolean {
  if (treeSelfPick === 0 || treeSelfPick === 1) return treeSelfPick === 1;
  return meadowSelfPick === 1;
}

/** Rundet auf zwei Nachkommastellen (≈ 1 km) – „ungefähre“ Position ohne Fläche. */
export function roundCoord(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Öffentliche Position eines Baums nach Einstellung:
 * exakt, ungefähr (gerundeter Mittelpunkt der Fläche, sonst gerundete Baumposition)
 * oder gar nicht. Auch der Flächenmittelpunkt wird gerundet – sonst verriete ein
 * „ungefährer“ Baum die genaue Lage einer verborgenen/ungefähren Fläche.
 */
export function publicTreePosition(
  mode: PositionVisibility,
  tree: { lat: number | null; lng: number | null },
  meadowPolygon?: LatLng[] | null,
): (LatLng & { approx: boolean }) | null {
  if (mode === 'hidden' || tree.lat == null || tree.lng == null) return null;
  if (mode === 'exact') return { lat: tree.lat, lng: tree.lng, approx: false };
  const c = meadowPolygon && meadowPolygon.length >= 3 ? centroid(meadowPolygon) : null;
  if (c) return { lat: roundCoord(c.lat), lng: roundCoord(c.lng), approx: true };
  return { lat: roundCoord(tree.lat), lng: roundCoord(tree.lng), approx: true };
}

/** Öffentliche Darstellung einer Fläche: Umriss (exakt), nur Mittelpunkt (ungefähr) oder nichts. */
export function publicMeadowShape(mode: PositionVisibility, polygon: LatLng[]): { polygon: LatLng[] | null; center: LatLng | null } {
  if (mode === 'hidden' || polygon.length < 3) return { polygon: null, center: null };
  const c = centroid(polygon);
  if (mode === 'exact') return { polygon, center: c };
  return { polygon: null, center: c ? { lat: roundCoord(c.lat), lng: roundCoord(c.lng) } : null };
}
