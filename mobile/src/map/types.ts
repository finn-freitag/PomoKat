import type { DeterminationStatus } from '@/domain/types';
import type { LatLng } from '@/lib/geo';
import type { Bounds } from './tileCache';
import type { TileSource } from './tileSources';

export type MapMode = 'view' | 'place' | 'draw';

export type MapTree = {
  id: string;
  lat: number;
  lng: number;
  label: string | null;
  status: DeterminationStatus | null;
  pick?: boolean; // Selbstpflücken erlaubt
  selected?: boolean;
};

export type MapMeadow = { id: string; name: string; color: string; polygon: LatLng[] };

export type MapViewState = { lat: number; lng: number; zoom: number; bounds: Bounds };

export type MapProps = {
  source: TileSource;
  meadows: MapMeadow[];
  trees: MapTree[];
  mode: MapMode;
  /** Startpunkte beim Wechsel in den Zeichenmodus (z. B. bestehendes Polygon bearbeiten). */
  drawStart?: LatLng[];
  user?: { lat: number; lng: number; accuracy: number } | null;
  initialView?: { lat: number; lng: number; zoom: number } | null;
  /** Beim ersten Laden auf diese Punkte zoomen (falls keine initialView). */
  initialFit?: LatLng[];
  onTreeTap?: (id: string) => void;
  onMeadowTap?: (id: string) => void;
  onDraw?: (points: LatLng[]) => void;
  onView?: (v: MapViewState) => void;
  onLongPress?: (p: LatLng) => void;
};

export type MapHandle = {
  flyTo: (p: LatLng, zoom?: number) => void;
  fit: (points: LatLng[]) => void;
  drawAddCenter: () => void;
  drawUndo: () => void;
  zoom: (delta: number) => void;
};
