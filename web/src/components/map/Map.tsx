'use client';

import dynamic from 'next/dynamic';

/** Leaflet nur im Browser laden. */
export const Map = dynamic(() => import('./LeafletMap'), {
  ssr: false,
  loading: () => <div className="map" aria-busy="true" />,
});
