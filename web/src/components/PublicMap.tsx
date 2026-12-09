'use client';

import type { MapMarker, MapMeadow, MapTree } from './map/LeafletMap';
import { Map } from './map/Map';

/** Karte für öffentliche Seiten (nur freigegebene Positionen). */
export function PublicMap({ trees, meadows, markers, className }: { trees: MapTree[]; meadows: MapMeadow[]; markers?: MapMarker[]; className?: string }) {
  return <Map tileSource="esri" meadows={meadows} trees={trees} markers={markers} className={className} fitKey="public" />;
}
