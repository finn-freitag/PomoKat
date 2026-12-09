import { Directory, File, Paths } from 'expo-file-system';

import { latToTileY, lngToTileX } from '@/lib/geo';
import { tileUrl, type TileSource } from './tileSources';

/**
 * Persistenter Kachel-Cache im App-Dokumentenverzeichnis.
 * Jede einmal angesehene Kachel bleibt offline verfügbar; zusätzlich können
 * ganze Gebiete vorab heruntergeladen werden (sofern die Quelle es erlaubt).
 */

const root = () => new Directory(Paths.document, 'tiles');

function tileFile(src: TileSource, z: number, x: number, y: number) {
  return new File(root(), src.id, String(z), String(x), `${y}.img`);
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

async function download(src: TileSource, z: number, x: number, y: number): Promise<File | null> {
  const file = tileFile(src, z, x, y);
  if (file.exists) return file;
  return limited(async () => {
    try {
      const dir = file.parentDirectory;
      if (!dir.exists) dir.create({ intermediates: true });
      const res = await fetch(tileUrl(src, z, x, y));
      if (!res.ok) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!isImage(bytes)) return null; // z. B. WMS-Fehlermeldung als XML – nicht cachen
      file.create({ overwrite: true });
      await file.write(bytes);
      return file;
    } catch {
      return null;
    }
  });
}

/** Liefert eine Kachel als data-URI (aus dem Cache oder frisch geladen) – null wenn offline & nicht gecacht. */
export async function getTileDataUri(src: TileSource, z: number, x: number, y: number): Promise<string | null> {
  const file = await download(src, z, x, y);
  if (!file) return null;
  try {
    const bytes = await file.bytes();
    const b64 = await file.base64();
    return `data:${mimeOf(bytes)};base64,${b64}`;
  } catch {
    return null;
  }
}

export type Bounds = { north: number; south: number; east: number; west: number };

export function tilesInBounds(b: Bounds, minZ: number, maxZ: number) {
  const tiles: { z: number; x: number; y: number }[] = [];
  for (let z = minZ; z <= maxZ; z++) {
    const x0 = lngToTileX(b.west, z), x1 = lngToTileX(b.east, z);
    const y0 = latToTileY(b.north, z), y1 = latToTileY(b.south, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push({ z, x, y });
  }
  return tiles;
}

/** Lädt alle Kacheln eines Gebiets für die Offline-Nutzung herunter. */
export async function downloadArea(
  src: TileSource,
  b: Bounds,
  minZ: number,
  maxZ: number,
  onProgress: (done: number, total: number) => void,
  isCancelled: () => boolean,
): Promise<{ ok: number; failed: number }> {
  const tiles = tilesInBounds(b, minZ, Math.min(maxZ, src.maxNativeZoom));
  let done = 0, ok = 0, failed = 0;
  onProgress(0, tiles.length);
  // Feste Zahl von Workern, die vor jeder Kachel den Abbruch prüfen – so
  // greift „Abbrechen“ sofort und nicht erst nach allen eingeplanten Kacheln.
  let next = 0;
  const worker = async () => {
    while (next < tiles.length && !isCancelled()) {
      const t = tiles[next++];
      const f = await download(src, t.z, t.x, t.y);
      if (f) ok++;
      else failed++;
      onProgress(++done, tiles.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, tiles.length) }, worker));
  return { ok, failed };
}

export function cacheSizeBytes(): number {
  const d = root();
  return d.exists ? (d.size ?? 0) : 0;
}

export function clearTileCache() {
  const d = root();
  if (d.exists) d.delete();
}
