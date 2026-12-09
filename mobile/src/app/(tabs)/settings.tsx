import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { CloudSection } from '@/components/CloudSection';
import { Button, Card, Field, Icon, Input, KeyValue, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { getSettings, getStats, listTreeSummaries, setSetting, type Settings } from '@/db/repo';
import { speciesDef } from '@/domain/constants';
import { useData } from '@/lib/store';
import { cacheSizeBytes, clearTileCache, downloadArea, tilesInBounds, type Bounds } from '@/map/tileCache';
import { resolveTileSource, TILE_SOURCES } from '@/map/tileSources';
import { filterTrees, isValidTileTemplate, speciesCounts } from '@pomokat/shared';
import { exportBackup, exportCSV, exportGeoJSON, exportGPX, exportGraftCSV, exportKML } from '@/services/export';
import { getQueueState, type QueueState } from '@/services/uploadQueue';
import { colors, font, radius, space } from '@/theme';

const QUEUE_TEXT: Record<QueueState['reason'], string> = {
  'no-cloud': 'Fotos sind sicher lokal gespeichert. Der Upload startet, sobald du mit einer PomoKat-Cloud verbunden bist.',
  'waiting-wifi': 'Warte auf WLAN …',
  offline: 'Offline – Upload folgt automatisch.',
  uploading: 'Upload läuft …',
  idle: 'Alles hochgeladen.',
};

export default function SettingsScreen() {
  const { data: settings } = useData(getSettings);
  if (!settings) return <Screen><T muted>Lädt …</T></Screen>;
  return <SettingsForm s={settings} />;
}

const cacheMbNow = () => cacheSizeBytes() / 1024 / 1024;

function SettingsForm({ s }: { s: Settings }) {
  const { data: stats } = useData(getStats);
  const { data: allTrees = [] } = useData(() => listTreeSummaries());
  const bySpecies = speciesCounts(filterTrees(allTrees, {}));
  const { data: queue } = useData(getQueueState);
  const [name, setName] = useState(s.userName);
  const [customUrl, setCustomUrl] = useState(s.customTileUrl);
  const [dl, setDl] = useState<{ done: number; total: number } | null>(null);
  const [cacheMb, setCacheMb] = useState(cacheMbNow);
  const cancelDl = useRef(false);
  const source = resolveTileSource(s.tileSource, s.customTileUrl);

  /** Eigene Kachel-URL nur übernehmen, wenn sie gültig ist (https, {z}/{x}/{y}) – sonst bleibt die Karte schwarz. */
  function saveCustomUrl() {
    const url = customUrl.trim();
    if (url === s.customTileUrl) return;
    if (url && !isValidTileTemplate(url)) {
      Alert.alert('Kachel-URL ungültig', 'Die URL muss mit https:// beginnen und die Platzhalter {z}, {x} und {y} enthalten.');
      setCustomUrl(s.customTileUrl);
      return;
    }
    setSetting('customTileUrl', url);
  }

  async function downloadCurrentArea() {
    let bounds: Bounds | null = null;
    try {
      bounds = JSON.parse(s.lastMapView).bounds ?? null;
    } catch {}
    if (!bounds) {
      Alert.alert('Offline-Karte', 'Bitte zuerst auf der Karte den gewünschten Ausschnitt anzeigen.');
      return;
    }
    const count = tilesInBounds(bounds, 14, Math.min(20, source.maxNativeZoom)).length;
    if (count > 6000) {
      Alert.alert('Ausschnitt zu groß', `Das wären ${count} Kacheln. Bitte auf der Karte weiter hineinzoomen (etwa auf die Größe einer Gemarkung).`);
      return;
    }
    Alert.alert('Offline-Karte laden', `Aktueller Kartenausschnitt, Zoom 14–${Math.min(20, source.maxNativeZoom)}: ${count} Kacheln (ca. ${Math.round(count * 0.03)} MB). Am besten im WLAN.`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Laden',
        onPress: async () => {
          cancelDl.current = false;
          setDl({ done: 0, total: count });
          const r = await downloadArea(source, bounds!, 14, 20, (done, total) => setDl({ done, total }), () => cancelDl.current);
          setDl(null);
          setCacheMb(cacheMbNow());
          Alert.alert('Offline-Karte', cancelDl.current ? 'Abgebrochen.' : `${r.ok} Kacheln gespeichert${r.failed ? `, ${r.failed} fehlgeschlagen` : ''}.`);
        },
      },
    ]);
  }

  return (
    <Screen>
      <SectionTitle>Ich</SectionTitle>
      <Field label="Dein Name" hint="Wird bei Einträgen und als Bestimmer/in vorgeschlagen.">
        <Input value={name} onChangeText={setName} onBlur={() => setSetting('userName', name.trim())} placeholder="Vor- und Nachname" />
      </Field>

      {stats ? (
        <Card>
          <KeyValue k="Bäume" v={`${stats.trees}${stats.gone ? ` (+ ${stats.gone} abgegangen)` : ''}`} />
          {bySpecies.length > 1 ? bySpecies.map((c) => <KeyValue key={c.species} k={`· ${speciesDef(c.species).plural}`} v={String(c.count)} />) : null}
          <KeyValue k="Flächen" v={String(stats.meadows)} />
          <KeyValue k="Sorten unbestimmt / vermutet" v={`${stats.unknown} / ${stats.suspected}`} />
        </Card>
      ) : null}

      <SectionTitle>Luftbild</SectionTitle>
      <View style={{ gap: space.sm }}>
        {[...TILE_SOURCES, { id: 'custom', name: 'Eigene Kachel-URL', description: 'XYZ-Vorlage mit {z}/{x}/{y}' }].map((t) => {
          const sel = s.tileSource === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setSetting('tileSource', t.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 2, borderColor: sel ? colors.primary : colors.border, backgroundColor: sel ? colors.primarySoft : colors.surface, minHeight: 64 },
                pressed && { opacity: 0.7 },
              ]}>
              <Icon name={sel ? 'radiobox-marked' : 'radiobox-blank'} size={28} color={sel ? colors.primary : colors.textMuted} />
              <View style={{ flex: 1 }}>
                <T bold>{t.name}</T>
                <T muted size={font.small}>
                  {t.description}
                </T>
              </View>
            </Pressable>
          );
        })}
        {s.tileSource === 'custom' ? (
          <Field label="Kachel-URL" hint="z. B. https://example.org/tiles/{z}/{x}/{y}.jpg">
            <Input value={customUrl} onChangeText={setCustomUrl} onBlur={saveCustomUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          </Field>
        ) : null}
      </View>

      {Platform.OS !== 'web' ? (
        <>
          <SectionTitle>Offline-Karten</SectionTitle>
          <Card>
            <T muted size={font.small}>
              Angesehene Kacheln werden automatisch gespeichert. Für Flächen ohne Netz kannst du den aktuellen Kartenausschnitt vorab laden.
            </T>
            <KeyValue k="Speicher belegt" v={`${cacheMb.toFixed(1)} MB`} />
            {dl ? (
              <>
                <T bold>
                  Lade Kacheln … {dl.done} / {dl.total}
                </T>
                <View style={{ height: 12, backgroundColor: colors.surfaceAlt, borderRadius: 6, overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: `${dl.total ? (dl.done / dl.total) * 100 : 0}%`, backgroundColor: colors.primary }} />
                </View>
                <Button title="Abbrechen" variant="secondary" onPress={() => (cancelDl.current = true)} />
              </>
            ) : source.allowBulkDownload ? (
              <Button title="Aktuellen Ausschnitt offline speichern" icon="download" onPress={downloadCurrentArea} />
            ) : (
              <T size={font.small} style={{ color: colors.warn }}>
                Die Quelle „{source.name}“ erlaubt keinen Massen-Download. Für Offline-Gebiete eine amtliche DOP-Quelle wählen – angesehene Kacheln bleiben trotzdem im Cache.
              </T>
            )}
            <Button
              title="Karten-Cache leeren"
              icon="delete-sweep-outline"
              variant="danger"
              onPress={() =>
                Alert.alert('Cache leeren?', 'Offline gespeicherte Kartenkacheln werden gelöscht.', [
                  { text: 'Abbrechen', style: 'cancel' },
                  {
                    text: 'Leeren',
                    style: 'destructive',
                    onPress: () => {
                      clearTileCache();
                      setCacheMb(0);
                    },
                  },
                ])
              }
            />
          </Card>
        </>
      ) : null}

      <SectionTitle>Fotos</SectionTitle>
      <Card>
        <Toggle label="Fotos nur im WLAN hochladen" value={s.uploadWifiOnly} onChange={(v) => setSetting('uploadWifiOnly', v)} hint="Schont das mobile Datenvolumen." />
        <KeyValue k="Fotos in Warteschlange" v={String(queue?.pending ?? 0)} />
        {queue && queue.pending ? (
          <T muted size={font.small}>
            {QUEUE_TEXT[queue.reason]}
          </T>
        ) : null}
      </Card>

      <SectionTitle>PomoKat-Cloud</SectionTitle>
      <CloudSection />

      <SectionTitle>Daten</SectionTitle>
      <Button title="Sortenkatalog" icon="food-apple-outline" variant="secondary" onPress={() => router.push('/varieties')} />
      <Button title="Pflegeplanung" icon="calendar-clock" variant="secondary" onPress={() => router.push('/tasks')} />
      <T muted size={font.small}>Export (eigene und geteilte Bäume, genaue Positionen, lesbare Statusnamen):</T>
      <Row gap={space.sm}>
        <Button title="CSV je Baum" icon="file-delimited-outline" variant="secondary" onPress={() => exportCSV()} style={{ flex: 1 }} />
        <Button title="CSV je Sorte" icon="file-delimited-outline" variant="secondary" onPress={() => exportGraftCSV()} style={{ flex: 1 }} />
      </Row>
      <Row gap={space.sm}>
        <Button title="GeoJSON" icon="map-outline" variant="secondary" onPress={() => exportGeoJSON()} style={{ flex: 1 }} />
        <Button title="KML" icon="earth" variant="secondary" onPress={() => exportKML()} style={{ flex: 1 }} />
        <Button title="GPX" icon="map-marker-path" variant="secondary" onPress={() => exportGPX()} style={{ flex: 1 }} />
      </Row>
      <Button title="Datensicherung (JSON)" icon="database-export-outline" variant="secondary" onPress={() => exportBackup()} />

      <T muted size={font.small} style={{ textAlign: 'center', marginTop: space.lg }}>
        PomoKat {Constants.expoConfig?.version ?? ''} · Open Source · ohne Anmeldung bleiben alle Daten auf deinem Gerät
      </T>
    </Screen>
  );
}
