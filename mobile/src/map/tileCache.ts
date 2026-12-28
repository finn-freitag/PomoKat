import Constants from 'expo-constants';
import { Directory, File, Paths } from 'expo-file-system';

import {
  countTilesInBounds,
  isTileCoveredByBounds,
  tileRangeForZoom,
  tilesInBounds,
  type Bounds,
  type OfflineRegionSpec,
} from '@pomokat/shared';
import { tileUrl, type TileSource } from './tileSources';

export { countTilesInBounds, tilesInBounds, type Bounds };

/**
 * Persistenter Kachel-Cache im App-Dokumentenverzeichnis.
 * Jede einmal angesehene Kachel bleibt offline verfügbar; zusätzlich können
 * ganze Gebiete vorab heruntergeladen, geprüft und gezielt gelöscht werden.
 */

const root = () => new Directory(Paths.document, 'tiles');

function tileFileById(srcId: string, z: number, x: number, y: number) {
  return new File(root(), srcId, String(z), String(x), `${y}.img`);
}

function tileFile(src: TileSource, z: number, x: number, y: number) {
  return tileFileById(src.id, z, x, y);
}

function isImage(bytes: Uint8Array) {
  if (bytes.length < 4) return false;
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50;
  const webp = bytes[0] === 0x52 && bytes[1] === 0x49; // "RI"FF
  return jpeg || png || webp;
}

function mimeOf(bytes: Uint8Array) {
  if (bytes[0] === 0x89) return 'image/png';
  if (bytes[0] === 0x52) return 'image/webp';
  return 'image/jpeg';
}

// Begrenzte Parallelität, damit Kachelserver nicht überlastet werden.
const MAX_PARALLEL = 6;
const FETCH_TIMEOUT_MS = 10_000;
// Kachelserver (u. a. OpenStreetMap) verlangen einen eindeutigen User-Agent der App.
const USER_AGENT = `PomoKat/${Constants.expoConfig?.version ?? '1'} (+https://github.com/finn-freitag/PomoKat)`;
const MAX_INSPECT_TILES = 12_000;

let running = 0;
const queue: (() => void)[] = [];
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((r) => queue.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    queue.shift()?.();
  }
}

async function downloadTile(src: TileSource, z: number, x: number, y: number): Promise<{ file: File | null; cached: boolean }> {
  const file = tileFile(src, z, x, y);
  if (file.exists && (file.size ?? 0) > 0) return { file, cached: true };
  return limited(async () => {
    if (file.exists && (file.size ?? 0) > 0) return { file, cached: true };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const dir = file.parentDirectory;
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const res = await fetch(tileUrl(src, z, x, y), { signal: controller.signal, headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) return { file: null, cached: false };
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!isImage(bytes)) return { file: null, cached: false }; // z. B. WMS-Fehlermeldung als XML – nicht cachen
      file.create({ overwrite: true });
      await file.write(bytes);
      return { file, cached: false };
    } catch {
      return { file: null, cached: false };
    } finally {
      clearTimeout(timer);
    }
  });
}

/** Liefert eine Kachel als data-URI (aus dem Cache oder frisch geladen) – null wenn offline & nicht gecacht. */
export async function getTileDataUri(src: TileSource, z: number, x: number, y: number): Promise<string | null> {
  const { file } = await downloadTile(src, z, x, y);
  if (!file) return null;
  try {
    const bytes = await file.bytes();
    const b64 = await file.base64();
    return `data:${mimeOf(bytes)};base64,${b64}`;
  } catch {
    return null;
  }
}

export type AreaCacheInspection = {
  total: number;
  cached: number;
  missing: number;
  bytes: number;
};

/** Prüft auf dem Dateisystem, wie viele Kacheln eines Gebiets tatsächlich lokal vorhanden sind. */
export function inspectAreaCache(srcOrId: TileSource | string, b: Bounds, minZ: number, maxZ: number): AreaCacheInspection {
  const srcId = typeof srcOrId === 'string' ? srcOrId : srcOrId.id;
  const effectiveMaxZ = typeof srcOrId === 'string' ? maxZ : Math.min(maxZ, srcOrId.maxNativeZoom);
  const total = countTilesInBounds(b, minZ, effectiveMaxZ);
  if (total === 0) return { total: 0, cached: 0, missing: 0, bytes: 0 };
  if (total > MAX_INSPECT_TILES) return { total, cached: 0, missing: total, bytes: 0 };

  const srcDir = new Directory(root(), srcId);
  if (!srcDir.exists) return { total, cached: 0, missing: total, bytes: 0 };

  let cached = 0;
  let bytes = 0;
  for (let z = minZ; z <= effectiveMaxZ; z++) {
    const zDir = new Directory(srcDir, String(z));
    if (!zDir.exists) continue;
    const { x0, x1, y0, y1 } = tileRangeForZoom(b, z);
    for (let x = x0; x <= x1; x++) {
      const xDir = new Directory(zDir, String(x));
      if (!xDir.exists) continue;
      for (let y = y0; y <= y1; y++) {
        const f = new File(xDir, `${y}.img`);
        if (f.exists) {
          const sz = f.size ?? 0;
          if (sz > 0) {
            cached++;
            bytes += sz;
          }
        }
      }
    }
  }
  return { total, cached, missing: Math.max(0, total - cached), bytes };
}

export type DownloadProgress = {
  done: number;
  total: number;
  downloaded: number;
  skipped: number;
  failed: number;
};

/**
 * Lädt alle fehlenden Kacheln eines Gebiets für die Offline-Nutzung herunter.
 * Bereits lokal vorhandene Kacheln werden übersprungen (Resuming / Lücken füllen).
 */
export async function downloadArea(
  src: TileSource,
  b: Bounds,
  minZ: number,
  maxZ: number,
  onProgress: (p: DownloadProgress) => void,
  isCancelled: () => boolean,
): Promise<DownloadProgress> {
  const tiles = tilesInBounds(b, minZ, Math.min(maxZ, src.maxNativeZoom));
  let done = 0,
    downloaded = 0,
    skipped = 0,
    failed = 0;
  const emit = () => onProgress({ done, total: tiles.length, downloaded, skipped, failed });
  emit();

  if (tiles.length === 0) return { done: 0, total: 0, downloaded: 0, skipped: 0, failed: 0 };

  // Feste Zahl von Workern, die vor jeder Kachel den Abbruch prüfen – so
  // greift „Abbrechen“ sofort und nicht erst nach allen eingeplanten Kacheln.
  let next = 0;
  const worker = async () => {
    let skipStreak = 0;
    while (next < tiles.length && !isCancelled()) {
      const t = tiles[next++];
      const existing = tileFile(src, t.z, t.x, t.y);
      if (existing.exists && (existing.size ?? 0) > 0) {
        skipped++;
        done++;
        skipStreak++;
        if (skipStreak >= 40) {
          skipStreak = 0;
          emit();
          await new Promise<void>((r) => setTimeout(r, 0));
        }
        continue;
      }
      skipStreak = 0;
      const res = await downloadTile(src, t.z, t.x, t.y);
      if (res.file) {
        if (res.cached) skipped++;
        else downloaded++;
      } else {
        failed++;
      }
      done++;
      emit();
    }
  };

  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, tiles.length) }, worker));
  emit();
  return { done, total: tiles.length, downloaded, skipped, failed };
}

/**
 * Löscht Kacheln eines entfernten Gebiets – Kacheln, die noch von anderen
 * gespeicherten Gebieten derselben Quelle abgedeckt werden, bleiben erhalten.
 */
export function deleteRegionTiles(
  srcId: string,
  b: Bounds,
  minZ: number,
  maxZ: number,
  keepRegions: OfflineRegionSpec[],
): { deleted: number; kept: number } {
  const srcDir = new Directory(root(), srcId);
  if (!srcDir.exists) return { deleted: 0, kept: 0 };

  const sameSourceKeep = keepRegions.filter((r) => r.source_id === srcId);
  let deleted = 0;
  let kept = 0;

  for (let z = minZ; z <= maxZ; z++) {
    const zDir = new Directory(srcDir, String(z));
    if (!zDir.exists) continue;
    const { x0, x1, y0, y1 } = tileRangeForZoom(b, z);
    for (let x = x0; x <= x1; x++) {
      const xDir = new Directory(zDir, String(x));
      if (!xDir.exists) continue;
      for (let y = y0; y <= y1; y++) {
        if (isTileCoveredByBounds(z, x, y, sameSourceKeep)) {
          kept++;
          continue;
        }
        const f = new File(xDir, `${y}.img`);
        if (f.exists) {
          try {
            f.delete();
            deleted++;
          } catch {}
        }
      }
      try {
        if (xDir.exists && xDir.list().length === 0) xDir.delete();
      } catch {}
    }
    try {
      if (zDir.exists && zDir.list().length === 0) zDir.delete();
    } catch {}
  }

  return { deleted, kept };
}

export function sourceCacheSizeBytes(srcId: string): number {
  const d = new Directory(root(), srcId);
  return d.exists ? (d.size ?? 0) : 0;
}

export function cacheSizeBytes(): number {
  const d = root();
  return d.exists ? (d.size ?? 0) : 0;
}

export type CacheBreakdown = {
  totalBytes: number;
  regionsBytes: number;
  otherBytes: number;
  bySource: Record<string, number>;
};

/** Aufschlüsselung des lokalen Kachel-Caches in gespeicherte Gebiete vs. Ansicht-Cache. */
export function cacheBreakdown(regions: OfflineRegionSpec[]): CacheBreakdown {
  const d = root();
  const totalBytes = d.exists ? (d.size ?? 0) : 0;
  const bySource: Record<string, number> = {};
  if (d.exists) {
    try {
      for (const entry of d.list()) {
        if (entry instanceof Directory) bySource[entry.name] = entry.size ?? 0;
      }
    } catch {}
  }

  // Deduplizierte Größe der gespeicherten Gebiete (ohne Doppelzählung bei Überlappung)
  let regionsBytes = 0;
  const seen = new Set<string>();
  for (const r of regions) {
    const srcDir = new Directory(d, r.source_id);
    if (!srcDir.exists) continue;
    const count = countTilesInBounds(r, r.min_zoom, r.max_zoom);
    if (count > MAX_INSPECT_TILES) continue;
    for (let z = r.min_zoom; z <= r.max_zoom; z++) {
      const zDir = new Directory(srcDir, String(z));
      if (!zDir.exists) continue;
      const { x0, x1, y0, y1 } = tileRangeForZoom(r, z);
      for (let x = x0; x <= x1; x++) {
        const xDir = new Directory(zDir, String(x));
        if (!xDir.exists) continue;
        for (let y = y0; y <= y1; y++) {
          const key = `${r.source_id}/${z}/${x}/${y}`;
          if (seen.has(key)) continue;
          const f = new File(xDir, `${y}.img`);
          if (f.exists) {
            const sz = f.size ?? 0;
            if (sz > 0) {
              seen.add(key);
              regionsBytes += sz;
            }
          }
        }
      }
    }
  }

  regionsBytes = Math.min(totalBytes, regionsBytes);
  return {
    totalBytes,
    regionsBytes,
    otherBytes: Math.max(0, totalBytes - regionsBytes),
    bySource,
  };
}

export function clearTileCache() {
  const d = root();
  if (d.exists) d.delete();
}
