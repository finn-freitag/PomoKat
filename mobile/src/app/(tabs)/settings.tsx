import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { CloudSection } from '@/components/CloudSection';
import { Button, Card, Field, Icon, Input, KeyValue, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { clearOfflineRegions, getSettings, getStats, listOfflineRegions, listTreeSummaries, setSetting, type Settings } from '@/db/repo';
import { speciesDef } from '@/domain/constants';
import { useData } from '@/lib/store';
import { cacheSizeBytes, clearTileCache } from '@/map/tileCache';
import { resolveTileSource, TILE_SOURCES } from '@/map/tileSources';
import { filterTrees, formatBytes, isRegionComplete, isValidTileTemplate, speciesCounts } from '@pomokat/shared';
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

function SettingsForm({ s }: { s: Settings }) {
  const focused = useIsFocused();
  const { data: stats } = useData(getStats);
  const { data: allTrees = [] } = useData(() => listTreeSummaries());
  const { data: offlineRegions = [] } = useData(listOfflineRegions);
  const bySpecies = speciesCounts(filterTrees(allTrees, {}));
  const { data: queue } = useData(getQueueState);
  const [name, setName] = useState(s.userName);
  const [customUrl, setCustomUrl] = useState(s.customTileUrl);
  const { data: cacheBytes = 0, reload: reloadCache } = useData(async () => (Platform.OS === 'web' ? 0 : cacheSizeBytes()), [focused]);
  const source = resolveTileSource(s.tileSource, s.customTileUrl);

  const completeRegions = offlineRegions.filter(isRegionComplete).length;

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
        <T muted size={font.small}>
          Hinweis: Kartenkacheln werden direkt vom gewählten Anbieter geladen (dabei wird technisch bedingt deine IP-Adresse übermittelt; Esri hat seinen Sitz in den USA, NRW/Bayern-DOP laufen auf Servern deutscher Behörden).
        </T>
      </View>

      {Platform.OS !== 'web' ? (
        <>
          <SectionTitle>Offline-Karten</SectionTitle>
          <Card>
            <T muted size={font.small}>
              Wähle gezielt Flächen oder Ausschnitte zum Vorab-Download und behalte den Überblick über deine gespeicherten Gebiete.
            </T>
            <KeyValue
              k="Gespeicherte Gebiete"
              v={
                offlineRegions.length
                  ? `${offlineRegions.length}${completeRegions < offlineRegions.length ? ` (${completeRegions} vollständig)` : ''}`
                  : 'Keine'
              }
            />
            <KeyValue k="Speicher belegt" v={formatBytes(cacheBytes)} />
            {!source.allowBulkDownload ? (
              <T size={font.small} style={{ color: colors.warn }}>
                „{source.name}“ erlaubt keinen Gebiets-Download. Im Offline-Manager kannst du direkt auf eine amtliche DOP-Quelle wechseln.
              </T>
            ) : null}
            <Button title="Offline-Gebiete verwalten" icon="map-check-outline" onPress={() => router.push('/offline-maps')} />
            <Button
              title="Karten-Cache leeren"
              icon="delete-sweep-outline"
              variant="danger"
              disabled={cacheBytes === 0 && offlineRegions.length === 0}
              onPress={() =>
                Alert.alert('Cache leeren?', 'Alle offline gespeicherten Kartenkacheln und Gebiete werden gelöscht.', [
                  { text: 'Abbrechen', style: 'cancel' },
                  {
                    text: 'Leeren',
                    style: 'destructive',
                    onPress: async () => {
                      clearTileCache();
                      await clearOfflineRegions();
                      reloadCache();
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

      <SectionTitle>Datenschutz & Rechtliches</SectionTitle>
      <Card>
        <T muted size={font.small}>
          Ohne Cloud-Anmeldung bleiben alle Daten ausschließlich lokal auf deinem Gerät (kein Tracking, keine Werbung). EXIF-/GPS-Metadaten werden beim Speichern von Fotos entfernt. Standort (GPS), Kamera und Mikrofon (Diktierfunktion) werden nur auf deinen Wunsch genutzt.
        </T>
        {s.cloudUrl ? (
          <Row gap={space.sm}>
            <Button title="Datenschutz (Server)" icon="shield-check-outline" variant="secondary" onPress={() => Linking.openURL(`${s.cloudUrl}/datenschutz`)} style={{ flex: 1 }} />
            <Button title="Impressum" icon="information-outline" variant="secondary" onPress={() => Linking.openURL(`${s.cloudUrl}/impressum`)} style={{ flex: 1 }} />
          </Row>
        ) : null}
      </Card>

      <T muted size={font.small} style={{ textAlign: 'center', marginTop: space.lg }}>
        PomoKat {Constants.expoConfig?.version ?? ''} · Open Source · ohne Anmeldung bleiben alle Daten auf deinem Gerät
      </T>
    </Screen>
  );
}
