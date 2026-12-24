import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';

import { getTileDataUri } from './tileCache';
import type { MapHandle, MapProps } from './types';

type Post = (msg: object) => void;

/**
 * Plattformunabhängige Logik der Karte: synchronisiert Props in die
 * Leaflet-Seite und verarbeitet deren Nachrichten (inkl. Kachelanfragen).
 */
export function useMapBridge(props: MapProps, ref: Ref<MapHandle> | undefined, post: Post) {
  const [ready, setReady] = useState(false);
  const propsRef = useRef(props);
  const sourceRef = useRef(props.source);
  const didInitView = useRef(false);
  useEffect(() => {
    propsRef.current = props;
    sourceRef.current = props.source;
  });

  const handleMessage = useCallback(
    (raw: string) => {
      let msg: any;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      const p = propsRef.current;
      switch (msg.type) {
        case 'ready':
          setReady(true);
          break;
        case 'tileReq': {
          const src = sourceRef.current;
          getTileDataUri(src, msg.z, msg.x, msg.y).then((data) => {
            if (sourceRef.current.id === src.id) post({ type: 'tile', id: msg.id, src: data });
          });
          break;
        }
        case 'treeTap':
          p.onTreeTap?.(msg.id);
          break;
        case 'meadowTap':
          p.onMeadowTap?.(msg.id);
          break;
        case 'draw':
          p.onDraw?.(msg.points);
          break;
        case 'view':
          p.onView?.(msg);
          break;
        case 'longPress':
          p.onLongPress?.({ lat: msg.lat, lng: msg.lng });
          break;
      }
    },
    [post],
  );

  // Kachelquelle
  useEffect(() => {
    if (ready) post({ type: 'tiles', source: { maxNativeZoom: props.source.maxNativeZoom, attribution: props.source.attribution, id: props.source.id } });
  }, [ready, props.source.id, props.source.url, props.source.maxNativeZoom, props.source.attribution, post]);

  // Startansicht (einmalig)
  useEffect(() => {
    if (!ready || didInitView.current) return;
    didInitView.current = true;
    if (props.initialView) post({ type: 'view', ...props.initialView });
    else if (props.initialFit?.length) post({ type: 'fit', points: props.initialFit, padding: props.initialFitPadding });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Daten
  useEffect(() => {
    if (ready) post({ type: 'data', meadows: props.meadows, trees: props.trees });
  }, [ready, props.meadows, props.trees, post]);

  // Offline-Gebiete (Abdeckungs-Rechtecke)
  useEffect(() => {
    if (ready) post({ type: 'offlineRegions', regions: props.offlineRegions ?? [] });
  }, [ready, props.offlineRegions, post]);

  // Modus
  useEffect(() => {
    if (ready) post({ type: 'mode', mode: props.mode, points: props.mode === 'draw' ? (props.drawStart ?? []) : [] });
    // drawStart bewusst nur beim Moduswechsel übernehmen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, props.mode]);

  // Eigene Position
  useEffect(() => {
    if (ready) post({ type: 'user', user: props.user ?? null });
  }, [ready, props.user, post]);

  // Kompass-Blickrichtung
  useEffect(() => {
    if (ready) post({ type: 'heading', heading: props.heading ?? null });
  }, [ready, props.heading, post]);

  useImperativeHandle(
    ref,
    () => ({
      flyTo: (p, zoom) => post({ type: 'flyTo', lat: p.lat, lng: p.lng, zoom }),
      fit: (points, padding) => post({ type: 'fit', points, padding }),
      drawAddCenter: () => post({ type: 'drawAddCenter' }),
      drawUndo: () => post({ type: 'drawUndo' }),
      zoom: (delta) => post({ type: 'zoom', delta }),
    }),
    [post],
  );

  return { handleMessage, ready };
}
