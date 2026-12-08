import { useCallback, useMemo, useRef, type ComponentType, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { buildMapHtml } from './leafletHtml';
import type { MapHandle, MapProps } from './types';
import { useMapBridge } from './useMapBridge';

// Die Typdefinitionen von react-native-webview 14 kollidieren aktuell mit den
// React-Native-0.88-Typen (Props werden zu `never`) – zur Laufzeit ist alles korrekt.
type WebViewHandle = { injectJavaScript: (js: string) => void };
const WV = WebView as unknown as ComponentType<Record<string, unknown> & { ref?: Ref<WebViewHandle> }>;

/** Native Karte: Leaflet in einer WebView. */
export function MapView({ ref, ...props }: MapProps & { ref?: Ref<MapHandle> }) {
  const webRef = useRef<WebViewHandle>(null);
  const html = useMemo(() => buildMapHtml(), []);

  const post = useCallback((msg: object) => {
    const js = `window.__recv && window.__recv(${JSON.stringify(JSON.stringify(msg))}); true;`;
    webRef.current?.injectJavaScript(js);
  }, []);

  const { handleMessage } = useMapBridge(props, ref, post);

  return (
    <View style={StyleSheet.absoluteFill}>
      <WV
        ref={webRef}
        source={{ html, baseUrl: 'https://pomokat.local/' }}
        originWhitelist={['*']}
        onMessage={(e: { nativeEvent: { data: string } }) => handleMessage(e.nativeEvent.data)}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setBuiltInZoomControls={false}
        style={styles.web}
        androidLayerType="hardware"
      />
    </View>
  );
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: '#2a2a2a' } });
