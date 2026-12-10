import { describe, expect, it } from 'vitest';

import {
  AVG_TILE_BYTES,
  boundsContainsPoint,
  boundsContainsPolygon,
  boundsCorners,
  boundsDimensionsMeters,
  boundsFromPoints,
  countTilesInBounds,
  estimateBytes,
  expandBoundsByMeters,
  findCoveringRegion,
  formatBytes,
  formatDimensions,
  insetBounds,
  isMeadowCoveredByRegions,
  isRegionComplete,
  isTileCoveredByBounds,
  MAX_OFFLINE_TILES,
  normalizeBounds,
  outerBoundsForInset,
  resolveZoomRange,
  tilesInBounds,
  ZOOM_PRESETS,
  type Bounds,
  type OfflineRegionSpec,
} from '../src/offlineMaps';

const MEADOW_POLY = [
  { lat: 51.000, lng: 7.500 },
  { lat: 51.000, lng: 7.502 },
  { lat: 51.001, lng: 7.502 },
  { lat: 51.001, lng: 7.500 },
];

describe('Bounds, Puffer und Abmessungen', () => {
  it('berechnet Bounds aus Punkten und erweitert um Meter-Puffer', () => {
    expect(boundsFromPoints([])).toBeNull();

    const tight = boundsFromPoints(MEADOW_POLY)!;
    expect(tight).toEqual({ north: 51.001, south: 51.0, east: 7.502, west: 7.5 });

    const buffered = boundsFromPoints(MEADOW_POLY, 100)!;
    expect(buffered.north).toBeGreaterThan(tight.north);
    expect(buffered.south).toBeLessThan(tight.south);
    expect(buffered.east).toBeGreaterThan(tight.east);
    expect(buffered.west).toBeLessThan(tight.west);

    const dTight = boundsDimensionsMeters(tight);
    const dBuf = boundsDimensionsMeters(buffered);
    // +100 m auf beiden Seiten ≈ +200 m in Breite und Höhe
    expect(dBuf.heightM - dTight.heightM).toBeGreaterThan(195);
    expect(dBuf.heightM - dTight.heightM).toBeLessThan(205);
    expect(dBuf.widthM - dTight.widthM).toBeGreaterThan(195);
    expect(dBuf.widthM - dTight.widthM).toBeLessThan(205);
  });

  it('expandBoundsByMeters gibt bei margin <= 0 normalisierte Bounds zurück', () => {
    const inverted: Bounds = { north: 50, south: 51, east: 7, west: 8 };
    const norm = expandBoundsByMeters(inverted, 0);
    expect(norm).toEqual({ north: 51, south: 50, east: 8, west: 7 });
    expect(boundsCorners(norm)).toHaveLength(4);
  });

  it('formatiert Abmessungen in Metern und Kilometern', () => {
    const small = boundsFromPoints(MEADOW_POLY)!;
    const fmtSmall = formatDimensions(small);
    expect(fmtSmall).toMatch(/^\d+ m × \d+ m$/);

    const large: Bounds = { north: 51.02, south: 51.0, east: 7.53, west: 7.5 };
    const fmtLarge = formatDimensions(large);
    expect(fmtLarge).toContain('km');
  });

  it('insetBounds und outerBoundsForInset sind Umkehrfunktionen', () => {
    const outer: Bounds = { north: 51.08, south: 51.0, east: 7.62, west: 7.5 };
    const inner = insetBounds(outer, 0.12, 0.15);
    expect(inner.north).toBeLessThan(outer.north);
    expect(inner.south).toBeGreaterThan(outer.south);
    expect(inner.east).toBeLessThan(outer.east);
    expect(inner.west).toBeGreaterThan(outer.west);

    const restored = outerBoundsForInset(inner, 0.12, 0.15);
    expect(restored.north).toBeCloseTo(outer.north, 6);
    expect(restored.south).toBeCloseTo(outer.south, 6);
    expect(restored.east).toBeCloseTo(outer.east, 6);
    expect(restored.west).toBeCloseTo(outer.west, 6);
  });

  it('normalizeBounds begrenzt auf gültige Web-Mercator-Werte', () => {
    const b = normalizeBounds({ north: 95, south: -95, east: 200, west: -200 });
    expect(b.north).toBeLessThan(86);
    expect(b.south).toBeGreaterThan(-86);
    expect(b.east).toBe(180);
    expect(b.west).toBe(-180);
  });
});

describe('Kachelzählung, Detailstufen und Größenschätzung', () => {
  it('countTilesInBounds stimmt exakt mit tilesInBounds.length überein', () => {
    const b = boundsFromPoints(MEADOW_POLY, 100)!;
    const tiles = tilesInBounds(b, 14, 18);
    expect(countTilesInBounds(b, 14, 18)).toBe(tiles.length);
    expect(tiles.length).toBeGreaterThan(0);
    expect(countTilesInBounds(b, 18, 14)).toBe(0);
    expect(tilesInBounds(b, 18, 14)).toEqual([]);
  });

  it('resolveZoomRange begrenzt Detailstufen auf maxNativeZoom', () => {
    expect(ZOOM_PRESETS.map((p) => p.id)).toEqual(['uebersicht', 'standard', 'detail']);
    expect(resolveZoomRange('uebersicht', 21)).toEqual({ minZoom: 13, maxZoom: 17 });
    expect(resolveZoomRange('standard', 19)).toEqual({ minZoom: 14, maxZoom: 19 });
    expect(resolveZoomRange('detail', 21)).toEqual({ minZoom: 15, maxZoom: 21 });
    expect(resolveZoomRange('detail', 19)).toEqual({ minZoom: 15, maxZoom: 19 });
    expect(resolveZoomRange('detail', 14)).toEqual({ minZoom: 14, maxZoom: 14 });
  });

  it('schätzt und formatiert Speichergrößen', () => {
    expect(MAX_OFFLINE_TILES).toBe(6000);
    expect(estimateBytes(100)).toBe(100 * AVG_TILE_BYTES);
    expect(estimateBytes(-5)).toBe(0);
    expect(formatBytes(0)).toBe('0,0 MB');
    expect(formatBytes(45 * 1024)).toBe('45 KB');
    expect(formatBytes(5.5 * 1024 * 1024)).toBe('5,5 MB');
    expect(formatBytes(1.5 * 1024 * 1024 * 1024)).toBe('1,50 GB');
  });
});

describe('Flächenabdeckung und überlappungssicheres Löschen', () => {
  const coveringBounds = boundsFromPoints(MEADOW_POLY, 50)!;
  const partialBounds: Bounds = { north: 51.0005, south: 50.999, east: 7.503, west: 7.499 };

  const regions: OfflineRegionSpec[] = [
    {
      source_id: 'nrw_dop',
      ...coveringBounds,
      min_zoom: 14,
      max_zoom: 19,
      tile_count: 120,
      cached_count: 80, // unvollständig
    },
    {
      source_id: 'nrw_dop',
      ...coveringBounds,
      min_zoom: 14,
      max_zoom: 19,
      tile_count: 120,
      cached_count: 120, // vollständig
    },
    {
      source_id: 'by_dop',
      ...partialBounds,
      min_zoom: 14,
      max_zoom: 18,
      tile_count: 50,
      cached_count: 50,
    },
  ];

  it('prüft Punkt- und Polygonabdeckung', () => {
    expect(boundsContainsPoint(coveringBounds, MEADOW_POLY[0])).toBe(true);
    expect(boundsContainsPoint(partialBounds, MEADOW_POLY[2])).toBe(false);
    expect(boundsContainsPolygon(coveringBounds, MEADOW_POLY)).toBe(true);
    expect(boundsContainsPolygon(partialBounds, MEADOW_POLY)).toBe(false);
    expect(boundsContainsPolygon(coveringBounds, [])).toBe(false);
  });

  it('bevorzugt vollständige Offline-Gebiete der passenden Quelle', () => {
    expect(isRegionComplete(regions[0])).toBe(false);
    expect(isRegionComplete(regions[1])).toBe(true);

    const best = findCoveringRegion(MEADOW_POLY, regions, 'nrw_dop');
    expect(best).toBe(regions[1]);
    expect(isMeadowCoveredByRegions(MEADOW_POLY, regions, 'nrw_dop')).toBe(true);
    expect(isMeadowCoveredByRegions(MEADOW_POLY, [regions[0]], 'nrw_dop', true)).toBe(false);
    expect(isMeadowCoveredByRegions(MEADOW_POLY, [regions[0]], 'nrw_dop', false)).toBe(true);
    // Andere Quelle zählt nicht als Abdeckung
    expect(isMeadowCoveredByRegions(MEADOW_POLY, regions, 'esri')).toBe(false);
    expect(isMeadowCoveredByRegions(MEADOW_POLY, regions, 'by_dop')).toBe(false);
  });

  it('isTileCoveredByBounds schützt überlappende Kacheln beim Löschen', () => {
    const regionA: OfflineRegionSpec = {
      source_id: 'nrw_dop',
      north: 51.01,
      south: 51.0,
      east: 7.52,
      west: 7.5,
      min_zoom: 14,
      max_zoom: 16,
    };
    const regionB: OfflineRegionSpec = {
      source_id: 'nrw_dop',
      north: 51.01,
      south: 51.0,
      east: 7.53,
      west: 7.51,
      min_zoom: 15,
      max_zoom: 17,
    };
    const tilesA = tilesInBounds(regionA, 14, 16);
    const z14Tile = tilesA.find((t) => t.z === 14)!;
    // Zoom 14 ist nicht in regionB (min_zoom 15)
    expect(isTileCoveredByBounds(z14Tile.z, z14Tile.x, z14Tile.y, [regionB])).toBe(false);

    // Kacheln im überlappenden Bereich bei Zoom 15–16 werden durch regionB geschützt
    const tilesB15 = tilesInBounds(regionB, 15, 15);
    const sharedTile = tilesA.find((t) => t.z === 15 && tilesB15.some((b) => b.x === t.x && b.y === t.y));
    expect(sharedTile).toBeDefined();
    expect(isTileCoveredByBounds(sharedTile!.z, sharedTile!.x, sharedTile!.y, [regionB])).toBe(true);

    // Kacheln ganz im Westen von A (nur in A) sind nicht von B abgedeckt
    const onlyATile = tilesA.find((t) => t.z === 16 && !isTileCoveredByBounds(t.z, t.x, t.y, [regionB]));
    expect(onlyATile).toBeDefined();
    expect(isTileCoveredByBounds(onlyATile!.z, onlyATile!.x, onlyATile!.y, [regionA])).toBe(true);
  });
});
