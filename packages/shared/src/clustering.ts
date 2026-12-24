import { STATUS_RANK, statusFromRank } from './constants';
import type { Bounds } from './offlineMaps';
import type { DeterminationStatus } from './types';

export type ClusterTreeInput = {
  id: string;
  lat: number;
  lng: number;
  status?: DeterminationStatus | null;
  selected?: boolean;
};

export type ClusterNode<T extends ClusterTreeInput> =
  | { kind: 'tree'; tree: T }
  | {
      kind: 'cluster';
      id: string;
      lat: number;
      lng: number;
      count: number;
      bounds: Bounds;
      worstStatus: DeterminationStatus | null;
      trees: T[];
    };

export type ClusterOptions = {
  zoom: number;
  bounds?: Bounds | null;
  /** Rastergröße in Bildschirm-Pixeln (Standard: 52 px). */
  cellSizePx?: number;
  /** Ab dieser Zoomstufe werden Bäume einzeln statt gruppiert dargestellt (Standard: 18.5). */
  unclusterZoom?: number;
  /** Randpuffer für Viewport-Culling als Anteil der Sichtbreite/-höhe (Standard: 0.25). */
  bufferRatio?: number;
};

const MAX_LAT = 85.05112878;

function projectPixel(lat: number, lng: number, worldSize: number): { x: number; y: number } {
  const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
  const sin = Math.sin((clamped * Math.PI) / 180);
  const x = ((lng + 180) / 360) * worldSize;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize;
  return { x, y };
}

function rankOf(status: DeterminationStatus | null | undefined): number {
  if (!status) return 0;
  const idx = STATUS_RANK.indexOf(status);
  return idx >= 0 ? idx : 0;
}

type Bucket<T extends ClusterTreeInput> = {
  gx: number;
  gy: number;
  sumX: number;
  sumY: number;
  sumLat: number;
  sumLng: number;
  north: number;
  south: number;
  east: number;
  west: number;
  minRank: number;
  hasAnyStatus: boolean;
  trees: T[];
  mergedInto?: Bucket<T>;
};

function rootBucket<T extends ClusterTreeInput>(b: Bucket<T>): Bucket<T> {
  let cur = b;
  while (cur.mergedInto) cur = cur.mergedInto;
  return cur;
}

function mergeBuckets<T extends ClusterTreeInput>(target: Bucket<T>, source: Bucket<T>) {
  target.sumX += source.sumX;
  target.sumY += source.sumY;
  target.sumLat += source.sumLat;
  target.sumLng += source.sumLng;
  if (source.north > target.north) target.north = source.north;
  if (source.south < target.south) target.south = source.south;
  if (source.east > target.east) target.east = source.east;
  if (source.west < target.west) target.west = source.west;
  if (source.minRank < target.minRank) target.minRank = source.minRank;
  target.hasAnyStatus = target.hasAnyStatus || source.hasAnyStatus;
  for (const t of source.trees) target.trees.push(t);
  source.mergedInto = target;
}

/**
 * Schnelles räumliches Marker-Clustering + Viewport-Culling in O(N).
 * Verarbeitet problemlos 500–10.000+ Bäume ohne externe Abhängigkeiten.
 * Ausgewählte Bäume (`selected`) werden nie in einen Cluster geschluckt.
 */
export function clusterTrees<T extends ClusterTreeInput>(trees: readonly T[], opts: ClusterOptions): ClusterNode<T>[] {
  const { zoom, bounds, cellSizePx = 52, unclusterZoom = 18.5, bufferRatio = 0.25 } = opts;
  if (!trees.length) return [];

  let padNorth = 90,
    padSouth = -90,
    padEast = 180,
    padWest = -180;
  if (bounds) {
    const dLat = Math.max(0.0002, (bounds.north - bounds.south) * bufferRatio);
    const dLng = Math.max(0.0002, (bounds.east - bounds.west) * bufferRatio);
    padNorth = bounds.north + dLat;
    padSouth = bounds.south - dLat;
    padEast = bounds.east + dLng;
    padWest = bounds.west - dLng;
  }

  const visible: T[] = [];
  const pinned: T[] = [];
  for (const t of trees) {
    if (!Number.isFinite(t.lat) || !Number.isFinite(t.lng)) continue;
    if (t.selected) {
      pinned.push(t);
      continue;
    }
    if (bounds && (t.lat > padNorth || t.lat < padSouth || t.lng > padEast || t.lng < padWest)) {
      continue;
    }
    visible.push(t);
  }

  if (zoom >= unclusterZoom) {
    const out: ClusterNode<T>[] = visible.map((tree) => ({ kind: 'tree', tree }));
    for (const tree of pinned) out.push({ kind: 'tree', tree });
    return out;
  }

  const worldSize = 256 * 2 ** zoom;
  const grid = new Map<string, Bucket<T>>();
  const buckets: Bucket<T>[] = [];

  for (const t of visible) {
    const { x, y } = projectPixel(t.lat, t.lng, worldSize);
    const gx = Math.floor(x / cellSizePx);
    const gy = Math.floor(y / cellSizePx);
    const key = `${gx}:${gy}`;
    const r = t.status ? rankOf(t.status) : 0;
    const existing = grid.get(key);
    if (existing) {
      existing.sumX += x;
      existing.sumY += y;
      existing.sumLat += t.lat;
      existing.sumLng += t.lng;
      if (t.lat > existing.north) existing.north = t.lat;
      if (t.lat < existing.south) existing.south = t.lat;
      if (t.lng > existing.east) existing.east = t.lng;
      if (t.lng < existing.west) existing.west = t.lng;
      if (r < existing.minRank) existing.minRank = r;
      if (t.status) existing.hasAnyStatus = true;
      existing.trees.push(t);
    } else {
      const b: Bucket<T> = {
        gx,
        gy,
        sumX: x,
        sumY: y,
        sumLat: t.lat,
        sumLng: t.lng,
        north: t.lat,
        south: t.lat,
        east: t.lng,
        west: t.lng,
        minRank: r,
        hasAnyStatus: !!t.status,
        trees: [t],
      };
      grid.set(key, b);
      buckets.push(b);
    }
  }

  // Nachbarzellen verschmelzen, falls deren Schwerpunkte näher als 0.78 * cellSizePx liegen
  const mergeDistSq = (cellSizePx * 0.78) ** 2;
  const neighborOffsets = [
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ] as const;

  for (const b of buckets) {
    for (const [dx, dy] of neighborOffsets) {
      const nb = grid.get(`${b.gx + dx}:${b.gy + dy}`);
      if (!nb) continue;
      const a = rootBucket(b);
      const c = rootBucket(nb);
      if (a === c) continue;
      const ax = a.sumX / a.trees.length;
      const ay = a.sumY / a.trees.length;
      const cx = c.sumX / c.trees.length;
      const cy = c.sumY / c.trees.length;
      if ((ax - cx) ** 2 + (ay - cy) ** 2 <= mergeDistSq) {
        if (a.trees.length >= c.trees.length) mergeBuckets(a, c);
        else mergeBuckets(c, a);
      }
    }
  }

  const out: ClusterNode<T>[] = [];
  for (const b of buckets) {
    if (b.mergedInto) continue;
    const n = b.trees.length;
    if (n === 1) {
      out.push({ kind: 'tree', tree: b.trees[0] });
    } else {
      out.push({
        kind: 'cluster',
        id: `cluster:${b.trees[0].id}:${n}`,
        lat: b.sumLat / n,
        lng: b.sumLng / n,
        count: n,
        bounds: { north: b.north, south: b.south, east: b.east, west: b.west },
        worstStatus: b.hasAnyStatus ? statusFromRank(b.minRank) : 'unbestimmt',
        trees: b.trees,
      });
    }
  }
  for (const tree of pinned) out.push({ kind: 'tree', tree });
  return out;
}
