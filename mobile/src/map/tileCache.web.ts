import { tileUrl, type TileSource } from './tileSources';

/** Web-Variante: kein eigener Cache – der Browser cached Kacheln selbst. */
export async function getTileDataUri(src: TileSource, z: number, x: number, y: number): Promise<string | null> {
  return tileUrl(src, z, x, y);
}

export type Bounds = { north: number; south: number; east: number; west: number };

export function tilesInBounds(_b: Bounds, _minZ: number, _maxZ: number) {
  return [] as { z: number; x: number; y: number }[];
}

export async function downloadArea(): Promise<{ ok: number; failed: number }> {
  return { ok: 0, failed: 0 };
}

export function cacheSizeBytes(): number {
  return 0;
}

export function clearTileCache() {}
