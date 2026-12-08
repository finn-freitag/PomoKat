import { createElement, useCallback, useEffect, useMemo, useRef, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import { buildMapHtml } from './leafletHtml';
import type { MapHandle, MapProps } from './types';
import { useMapBridge } from './useMapBridge';

/** Web-Karte (Entwicklung/Vorschau im Browser): Leaflet in einem iframe. */
export function MapView({ ref, ...props }: MapProps & { ref?: Ref<MapHandle> }) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const html = useMemo(() => buildMapHtml(), []);

  const post = useCallback((msg: object) => {
    frameRef.current?.contentWindow?.postMessage({ __pomokatHost: true, payload: JSON.stringify(msg) }, '*');
  }, []);

  const { handleMessage } = useMapBridge(props, ref, post);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source === frameRef.current?.contentWindow && e.data?.__pomokat) handleMessage(e.data.payload);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [handleMessage]);

  return (
    <View style={StyleSheet.absoluteFill}>
      {createElement('iframe', {
        ref: frameRef,
        srcDoc: html,
        title: 'Karte',
        style: { border: 0, width: '100%', height: '100%', display: 'block' },
      })}
    </View>
  );
}
