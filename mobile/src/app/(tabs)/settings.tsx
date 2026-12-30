import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { CloudSection } from '@/components/CloudSection';
import { useToast } from '@/components/Toast';
import { Button, Card, ChoiceGroup, confirmDestructive, Field, Icon, Input, KeyValue, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { clearOfflineRegions, getSettings, getStats, listMeadows, listOfflineRegions, listTreeSummaries, setSetting, type Settings } from '@/db/repo';
import { speciesDef } from '@/domain/constants';
import { goToMap } from '@/lib/nav';
import { useData } from '@/lib/store';
import { cacheSizeBytes, clearTileCache } from '@/map/tileCache';
import { buildCustomWmsUrl, parseCustomWmsUrl, resolveTileSource, splitCustomWmsInput, STATE_DOP_SOURCES, TILE_SOURCES } from '@/map/tileSources';
import { filterTrees, formatBytes, isRegionComplete, isValidTileTemplate, isValidXyzTemplate, speciesCounts } from '@pomokat/shared';
import { createDemoMeadow, removeDemoMeadow } from '@/services/demoMeadow';
import { exportBackup, exportCSV, exportGeoJSON, exportGPX, exportGraftCSV, exportKML, exportZipBackup } from '@/services/export';
import { useCloudFeatures } from '@/services/reports';
import { useQueueState, type QueueState } from '@/services/uploadQueue';
import { colors, font, radius, space } from '@/theme';

const QUEUE_TEXT: Record<QueueState['reason'], string> = {
  'no-cloud': 'Fotos sind sicher lokal gespeichert. Der Upload startet, sobald du mit einer PomoKat-Cloud verbunden bist.',
  'waiting-wifi': 'Warte auf WLAN …',
  offline: 'Offline – Upload folgt automatisch.',
  uploading: 'Upload läuft …',
  'storage-full': 'Der Speicher in der Cloud ist voll. Die Fotos bleiben auf diesem Gerät und werden hochgeladen, sobald wieder Platz ist.',
  idle: 'Alles hochgeladen.',
};

export default function SettingsScreen() {
  const { data: settings } = useData(getSettings);
  if (!settings) return <Screen><T muted>Lädt …</T></Screen>;
  return <SettingsForm s={settings} />;
}

function SettingsForm({ s }: { s: Settings }) {
  const features = useCloudFeatures();
  const focused = useIsFocused();
  const toast = useToast();
  const { data: stats } = useData(getStats);
  const { data: allTrees = [] } = useData(() => listTreeSummaries());
  const { data: meadows = [] } = useData(listMeadows);
  const { data: offlineRegions = [] } = useData(listOfflineRegions);
  const bySpecies = speciesCounts(filterTrees(allTrees, {}));
  const queue = useQueueState();
  const [zipBusy, setZipBusy] = useState(false);
  const parsedWms = parseCustomWmsUrl(s.customTileUrl);
  const [name, setName] = useState(s.userName);
  const [customKind, setCustomKind] = useState<'xyz' | 'wms'>(parsedWms ? 'wms' : 'xyz');
  const [customUrl, setCustomUrl] = useState(parsedWms ? '' : s.customTileUrl);
  const [wmsBaseUrl, setWmsBaseUrl] = useState(parsedWms ? parsedWms.baseUrl : '');
  const [wmsLayers, setWmsLayers] = useState(parsedWms ? parsedWms.layers : '');
  const [wmsFormat, setWmsFormat] = useState<'image/jpeg' | 'image/png'>(parsedWms?.format ?? 'image/jpeg');
  const [showAllDops, setShowAllDops] = useState(false);
  const { data: cacheBytes = 0, reload: reloadCache } = useData(async () => (Platform.OS === 'web' ? 0 : cacheSizeBytes()), [focused]);
  const source = resolveTileSource(s.tileSource, s.customTileUrl);

  const completeRegions = offlineRegions.filter(isRegionComplete).length;

  /** Eigene XYZ-URL speichern (nur gültige HTTPS-Vorlage mit {z}/{x}/{y}). */
  function saveCustomXyzUrl() {
    const url = customUrl.trim();
    if (!url) {
      if (s.customTileUrl && !parsedWms) setSetting('customTileUrl', '');
      return;
    }
    if (!isValidXyzTemplate(url)) {
      Alert.alert('Kachel-URL ungültig', 'Die XYZ-URL muss mit https:// beginnen und die Platzhalter {z}, {x} und {y} enthalten.');
      return;
    }
    if (url !== s.customTileUrl) setSetting('customTileUrl', url);
  }

  function onWmsBaseChange(text: string) {
    const split = splitCustomWmsInput(text);
    if (split.layers && !wmsLayers.trim()) {
      setWmsBaseUrl(split.baseUrl);
      setWmsLayers(split.layers);
      setWmsFormat(split.format);
    } else {
      setWmsBaseUrl(text);
    }
  }

  /** Eigene WMS-Quelle prüfen und speichern. */
  function saveCustomWms() {
    const rawBase = wmsBaseUrl.trim();
    if (/\{bbox(?:-epsg-3857)?\}/i.test(rawBase)) {
      if (!isValidTileTemplate(rawBase)) {
        Alert.alert('WMS-URL ungültig', 'Bitte eine gültige https://-WMS-URL ohne Leerzeichen eingeben.');
        return;
      }
      setSetting('customTileUrl', rawBase);
      return;
    }
    const built = buildCustomWmsUrl(rawBase, wmsLayers, wmsFormat);
    if (!built || !isValidTileTemplate(built)) {
      Alert.alert('WMS-Angaben unvollständig', 'Bitte eine gültige https://-WMS-URL und mindestens einen Layer-Namen eingeben.');
      return;
    }
    setSetting('customTileUrl', built);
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

      <SectionTitle>Karte und Luftbild</SectionTitle>
      <View style={{ gap: space.sm }}>
        {[
          ...TILE_SOURCES.filter((t) => !t.id.endsWith('_dop')),
          ...STATE_DOP_SOURCES.filter((t) => showAllDops || s.tileSource === t.id),
          { id: 'custom', name: 'Eigene Kartenquelle (XYZ / WMS)', description: 'Eigener Kachelserver ({z}/{x}/{y}) oder WMS-Dienst' },
        ].map((t) => {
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
        <Button
          title={
            showAllDops
              ? 'Amtliche Bundesländer-DOPs einklappen'
              : `Amtliche Orthophotos wählen (${STATE_DOP_SOURCES.map((d) => d.shortName).join(', ')})`
          }
          icon={showAllDops ? 'chevron-up' : 'layers-outline'}
          variant="secondary"
          onPress={() => setShowAllDops((v) => !v)}
        />
        {s.tileSource === 'custom' ? (
          <Card>
            <Field label="Quellentyp">
              <ChoiceGroup
                options={[
                  { value: 'xyz', label: 'XYZ-Kacheln', icon: 'grid' },
                  { value: 'wms', label: 'WMS-Dienst', icon: 'layers-outline' },
                ]}
                value={customKind}
                onChange={(v) => v && setCustomKind(v)}
              />
            </Field>
            {customKind === 'xyz' ? (
              <Field label="Kachel-URL (XYZ)" hint="HTTPS mit {z}/{x}/{y}, z. B. https://example.org/tiles/{z}/{x}/{y}.jpg">
                <Input value={customUrl} onChangeText={setCustomUrl} onBlur={saveCustomXyzUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://example.org/tiles/{z}/{x}/{y}.jpg" />
                <Button title="XYZ-Quelle übernehmen" icon="check" variant="secondary" compact onPress={saveCustomXyzUrl} />
              </Field>
            ) : (
              <View style={{ gap: space.sm }}>
                <Field label="WMS-Dienst-URL" hint="HTTPS-Basis-URL (oder GetCapabilities-/GetMap-URL einfügen)">
                  <Input value={wmsBaseUrl} onChangeText={onWmsBaseChange} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://example.org/ows/wms" />
                </Field>
                {!/\{bbox(?:-epsg-3857)?\}/i.test(wmsBaseUrl) ? (
                  <>
                    <Field label="WMS-Layer" hint="Technischer Layer-Name des Dienstes, z. B. nw_dop_rgb oder dop20">
                      <Input value={wmsLayers} onChangeText={setWmsLayers} autoCapitalize="none" autoCorrect={false} placeholder="Layer-Name" />
                    </Field>
                    <Field label="Bildformat">
                      <ChoiceGroup
                        options={[
                          { value: 'image/jpeg', label: 'JPEG (Luftbild)' },
                          { value: 'image/png', label: 'PNG (transparent)' },
                        ]}
                        value={wmsFormat}
                        onChange={(v) => v && setWmsFormat(v)}
                      />
                    </Field>
                  </>
                ) : null}
                <Button title="WMS-Quelle übernehmen" icon="check" onPress={saveCustomWms} />
                {parsedWms ? (
                  <T size={font.small} style={{ color: colors.primaryDark }}>
                    Aktiv: {parsedWms.baseUrl}{parsedWms.layers ? ` · Layer „${parsedWms.layers}“` : ''}
                  </T>
                ) : null}
              </View>
            )}
          </Card>
        ) : null}
        <T muted size={font.small}>
          Hinweis: Kartenkacheln werden direkt vom gewählten Anbieter geladen (dabei wird technisch bedingt deine IP-Adresse übermittelt; OpenStreetMap wird von der OpenStreetMap Foundation in Großbritannien betrieben, die amtlichen DOP-Dienste der Bundesländer laufen auf Servern deutscher Behörden).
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
      <Row gap={space.sm}>
        <Button title="Sortenkatalog" icon="food-apple-outline" variant="secondary" onPress={() => router.push('/varieties')} style={{ flex: 1 }} />
        <Button title="Pflegeplanung" icon="calendar-clock" variant="secondary" onPress={() => router.push('/tasks')} style={{ flex: 1 }} />
      </Row>
      <Button
        title="QR-Plakette scannen"
        icon="qrcode-scan"
        variant="secondary"
        onPress={() => router.push('/scan')}
      />

      <T muted size={font.small}>Import & Wiederherstellung (GeoJSON, CSV, KML, GPX, JSON- & ZIP-Backup):</T>
      <Button
        title="Daten oder Sicherung importieren"
        icon="file-import-outline"
        onPress={() => router.push('/import')}
      />

      <T muted size={font.small}>Datensicherung:</T>
      <Button
        title={zipBusy ? 'Erstelle ZIP-Archiv …' : 'Komplett-Backup inkl. Fotos (ZIP)'}
        icon="folder-zip-outline"
        loading={zipBusy}
        onPress={async () => {
          setZipBusy(true);
          try {
            const { photoCount } = await exportZipBackup();
            toast({ message: `ZIP-Backup erstellt (${photoCount} ${photoCount === 1 ? 'Foto' : 'Fotos'} eingebettet)` });
          } catch (e) {
            Alert.alert('ZIP-Backup', e instanceof Error ? e.message : String(e));
          } finally {
            setZipBusy(false);
          }
        }}
      />
      <Button title="Datensicherung ohne Fotos (JSON)" icon="database-export-outline" variant="secondary" onPress={() => exportBackup()} />

      <T muted size={font.small}>Export für GIS, Tabellenkalkulation & Behörden:</T>
      <Row gap={space.sm}>
        <Button title="CSV je Baum" icon="file-delimited-outline" variant="secondary" onPress={() => exportCSV()} style={{ flex: 1 }} />
        <Button title="CSV je Sorte" icon="file-delimited-outline" variant="secondary" onPress={() => exportGraftCSV()} style={{ flex: 1 }} />
      </Row>
      <Row gap={space.sm}>
        <Button title="GeoJSON" icon="map-outline" variant="secondary" onPress={() => exportGeoJSON()} style={{ flex: 1 }} />
        <Button title="KML" icon="earth" variant="secondary" onPress={() => exportKML()} style={{ flex: 1 }} />
        <Button title="GPX" icon="map-marker-path" variant="secondary" onPress={() => exportGPX()} style={{ flex: 1 }} />
      </Row>

      <T muted size={font.small}>Einführung & Beispielbestand:</T>
      {s.demoMeadowId && meadows.some((m) => m.id === s.demoMeadowId) ? (
        <Button
          title="Beispielwiese wieder entfernen"
          icon="delete-outline"
          variant="danger"
          onPress={() =>
            confirmDestructive(
              'Beispielwiese entfernen?',
              'Die Demo-Wiese und ihre Beispielbäume werden von diesem Gerät gelöscht.',
              'Entfernen',
              async () => {
                await removeDemoMeadow();
                toast({ message: 'Beispielwiese entfernt' });
              },
            )
          }
        />
      ) : (
        <Row gap={space.sm}>
          <Button
            title="Beispielwiese laden"
            icon="sprout"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={async () => {
              const { meadowId } = await createDemoMeadow();
              toast({ message: 'Beispielwiese angelegt' });
              goToMap({ focusMeadow: meadowId });
            }}
          />
          <Button
            title="Einführung zeigen"
            icon="compass-outline"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => goToMap({ onboarding: '1' })}
          />
        </Row>
      )}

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
        {features?.terms ? <Button title="Nutzungsbedingungen" icon="file-document-outline" variant="secondary" onPress={() => Linking.openURL(`${features.baseUrl}/nutzungsbedingungen`)} /> : null}
      </Card>

      <T muted size={font.small} style={{ textAlign: 'center', marginTop: space.lg }}>
        PomoKat {Constants.expoConfig?.version ?? ''} · Open Source · ohne Anmeldung bleiben alle Daten auf deinem Gerät
      </T>
    </Screen>
  );
}
