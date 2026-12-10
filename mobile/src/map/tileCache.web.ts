import { countTilesInBounds, tilesInBounds, type Bounds, type OfflineRegionSpec } from '@pomokat/shared';
import { tileUrl, type TileSource } from './tileSources';

export { countTilesInBounds, tilesInBounds, type Bounds };

export type AreaCacheInspection = {
  total: number;
  cached: number;
  missing: number;
  bytes: number;
};

export type DownloadProgress = {
  done: number;
  total: number;
  downloaded: number;
  skipped: number;
  failed: number;
};

export type CacheBreakdown = {
  totalBytes: number;
  regionsBytes: number;
  otherBytes: number;
  bySource: Record<string, number>;
};

/** Web-Variante: kein eigener Cache – der Browser cached Kacheln selbst. */
export async function getTileDataUri(src: TileSource, z: number, x: number, y: number): Promise<string | null> {
  return tileUrl(src, z, x, y);
}

export function inspectAreaCache(srcOrId: TileSource | string, b: Bounds, minZ: number, maxZ: number): AreaCacheInspection {
  const effectiveMaxZ = typeof srcOrId === 'string' ? maxZ : Math.min(maxZ, srcOrId.maxNativeZoom);
  const total = countTilesInBounds(b, minZ, effectiveMaxZ);
  return { total, cached: 0, missing: total, bytes: 0 };
}

export async function downloadArea(
  _src: TileSource,
  _b: Bounds,
  _minZ: number,
  _maxZ: number,
  _onProgress: (p: DownloadProgress) => void,
  _isCancelled: () => boolean,
): Promise<DownloadProgress> {
  return { done: 0, total: 0, downloaded: 0, skipped: 0, failed: 0 };
}

export function deleteRegionTiles(
  _srcId: string,
  _b: Bounds,
  _minZ: number,
  _maxZ: number,
  _keepRegions: OfflineRegionSpec[],
): { deleted: number; kept: number } {
  return { deleted: 0, kept: 0 };
}

export function sourceCacheSizeBytes(_srcId: string): number {
  return 0;
}

export function cacheSizeBytes(): number {
  return 0;
}

export function cacheBreakdown(_regions: OfflineRegionSpec[]): CacheBreakdown {
  return { totalBytes: 0, regionsBytes: 0, otherBytes: 0, bySource: {} };
}

export function clearTileCache() {}
