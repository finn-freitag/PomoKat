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

export type MapOfflineRegion = {
  id: string;
  name: string;
  bounds: Bounds;
  complete: boolean;
};

export type MapViewState = { lat: number; lng: number; zoom: number; bounds: Bounds };

export type MapProps = {
  source: TileSource;
  meadows: MapMeadow[];
  trees: MapTree[];
  /** Optional: heruntergeladene Offline-Gebiete als dezente Abdeckungs-Rechtecke. */
  offlineRegions?: MapOfflineRegion[];
  mode: MapMode;
  /** Startpunkte beim Wechsel in den Zeichenmodus (z. B. bestehendes Polygon bearbeiten). */
  drawStart?: LatLng[];
  user?: { lat: number; lng: number; accuracy: number } | null;
  /** Kompass-Blickrichtung in Grad (0 = Nord, 90 = Ost, …). */
  heading?: number | null;
  initialView?: { lat: number; lng: number; zoom: number } | null;
  /** Beim ersten Laden auf diese Punkte zoomen (falls keine initialView). */
  initialFit?: LatLng[];
  /** Optionaler Rand in Pixeln für initialFit (Standard: 40). */
  initialFitPadding?: number;
  onTreeTap?: (id: string) => void;
  onMeadowTap?: (id: string) => void;
  onDraw?: (points: LatLng[]) => void;
  onView?: (v: MapViewState) => void;
  onLongPress?: (p: LatLng) => void;
};

export type MapHandle = {
  flyTo: (p: LatLng, zoom?: number) => void;
  fit: (points: LatLng[], padding?: number) => void;
  drawAddCenter: () => void;
  drawUndo: () => void;
  zoom: (delta: number) => void;
};
