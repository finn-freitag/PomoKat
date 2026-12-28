import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StatusBadge } from '@/components/domain';
import { OnboardingModal } from '@/components/OnboardingModal';
import { SyncStatusControl } from '@/components/SyncStatusBadge';
import { useToast } from '@/components/Toast';
import { Button, confirmDestructive, FabButton, Icon, Row, T } from '@/components/ui';
import { createMeadow, createTree, getSettings, listMeadows, listOfflineRegions, listTreeSummaries, moveTree, setSetting, updateMeadow } from '@/db/repo';
import { distance, polygonArea, formatArea, type LatLng } from '@/lib/geo';
import { relativeFromNow } from '@/lib/date';
import { useData } from '@/lib/store';
import { MapView } from '@/map/MapView';
import type { Bounds } from '@/map/tileCache';
import { DEFAULT_TILE_SOURCE, resolveTileSource } from '@/map/tileSources';
import type { MapHandle, MapMode, MapOfflineRegion, MapViewState } from '@/map/types';
import { removeDemoMeadow } from '@/services/demoMeadow';
import { averagedFix, useCompassHeading, useLivePosition, type Fix } from '@/services/location';
import { colors, font, radius, space } from '@/theme';
import { speciesDef } from '@/domain/constants';
import { boundsCorners, formatHeading, isRegionComplete, matchesTreeFilter, speciesFilterOptions, type SpeciesFilter } from '@pomokat/shared';

const GPS_AVG_MS = 8000;

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const params = useLocalSearchParams<{
    focusTree?: string;
    focusMeadow?: string;
    focusBounds?: string;
    showOffline?: string;
    editMeadow?: string;
    placeTree?: string;
    draw?: string;
    onboarding?: string;
    t?: string;
  }>();
  const mapRef = useRef<MapHandle>(null);
  const toast = useToast();

  const { data: settings } = useData(getSettings);
  const { data: trees = [], loading: treesLoading } = useData(() => listTreeSummaries());
  const treesLoaded = !treesLoading;
  const { data: meadows = [], loading: meadowsLoading } = useData(listMeadows);
  const meadowsLoaded = !meadowsLoading;
  const { data: offlineRegions = [] } = useData(listOfflineRegions);

  const [mode, setMode] = useState<MapMode>('view');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<LatLng[]>([]);
  const [drawStart, setDrawStart] = useState<LatLng[]>([]);
  const [editMeadowId, setEditMeadowId] = useState<string | null>(null);
  const [placeTreeId, setPlaceTreeId] = useState<string | null>(null);
  const [view, setView] = useState<MapViewState | null>(null);
  // Obstart-Filter (Tipp auf die Kopfzeile wechselt); abgegangene Bäume sind ausgeblendet
  const [species, setSpecies] = useState<SpeciesFilter>('all');
  const speciesOptions = useMemo(() => speciesFilterOptions(trees), [trees]);
  const visibleTrees = useMemo(() => trees.filter((t) => t.id === selectedId || matchesTreeFilter(t, { species })), [trees, species, selectedId]);
  const [gps, setGps] = useState<{ running: boolean; samples: number; last?: Fix; result?: Fix } | null>(null);
  const gpsCancel = useRef(false);
  const [onboardingManual, setOnboardingManual] = useState(false);

  const user = useLivePosition(focused && Platform.OS !== 'web');
  const heading = useCompassHeading(focused);

  const source = useMemo(() => resolveTileSource(settings?.tileSource ?? DEFAULT_TILE_SOURCE, settings?.customTileUrl ?? ''), [settings?.tileSource, settings?.customTileUrl]);
  const showOfflineOverlay = settings?.showOfflineOverlay ?? false;

  const sourceOfflineRegions = useMemo<MapOfflineRegion[]>(
    () =>
      offlineRegions
        .filter((r) => r.source_id === source.id)
        .map((r) => ({
          id: r.id,
          name: r.name,
          bounds: { north: r.north, south: r.south, east: r.east, west: r.west },
          complete: isRegionComplete(r),
        })),
    [offlineRegions, source.id],
  );
  const visibleOfflineRegions = useMemo(() => (showOfflineOverlay ? sourceOfflineRegions : []), [showOfflineOverlay, sourceOfflineRegions]);

  const initialView = useMemo(() => {
    if (!settings?.lastMapView) return null;
    try {
      return JSON.parse(settings.lastMapView) as { lat: number; lng: number; zoom: number };
    } catch {
      return null;
    }
  }, [settings?.lastMapView !== undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  const mapTrees = useMemo(
    () => visibleTrees.filter((t) => t.lat != null && t.lng != null && t.id !== placeTreeId).map((t) => ({ id: t.id, lat: t.lat!, lng: t.lng!, label: t.label, status: t.worst_status, pick: t.pick_allowed, selected: t.id === selectedId })),
    [visibleTrees, selectedId, placeTreeId],
  );
  const mapMeadows = useMemo(
    () => meadows.filter((m) => m.id !== editMeadowId || mode !== 'draw').map((m) => ({ id: m.id, name: m.name, color: m.color, polygon: m.polygon })),
    [meadows, editMeadowId, mode],
  );
  const initialFit = useMemo(() => [...meadows.flatMap((m) => m.polygon), ...mapTrees.map((t) => ({ lat: t.lat, lng: t.lng }))], [meadows.length > 0, mapTrees.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = trees.find((t) => t.id === selectedId) ?? null;

  // ── Deep-Links aus anderen Bildschirmen ──
  // Reagiert auf Navigation (externes Ereignis), daher setState im Effect gewollt.
  const handledLink = useRef<string | null>(null);
  const dataLoaded = treesLoaded && meadowsLoaded;

  // Bestehende Installationen mit bereits vorhandenen Daten automatisch als eingerichtet markieren
  const hasExistingData = trees.length > 0 || meadows.length > 0 || !!settings?.accountId;
  useEffect(() => {
    if (!settings || !dataLoaded || settings.onboardingDone) return;
    if (hasExistingData) {
      setSetting('onboardingDone', true, true).catch(() => {});
    }
  }, [settings, dataLoaded, hasExistingData]);

  const showOnboarding = onboardingManual || Boolean(settings && dataLoaded && !settings.onboardingDone && !hasExistingData);

  useEffect(() => {
    if (!params.t || !dataLoaded || handledLink.current === params.t) return;
    handledLink.current = params.t;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (params.onboarding === '1') {
      setOnboardingManual(true);
    } else if (params.focusTree) {
      const t = trees.find((x) => x.id === params.focusTree);
      if (t?.lat != null) {
        setSelectedId(t.id);
        mapRef.current?.flyTo({ lat: t.lat, lng: t.lng! }, 19);
      }
    } else if (params.focusMeadow) {
      const m = meadows.find((x) => x.id === params.focusMeadow);
      if (m?.polygon.length) mapRef.current?.fit(m.polygon);
    } else if (params.focusBounds) {
      if (params.showOffline === '1') setSetting('showOfflineOverlay', true);
      try {
        const b = JSON.parse(params.focusBounds) as Bounds;
        if (typeof b.north === 'number' && typeof b.south === 'number' && typeof b.east === 'number' && typeof b.west === 'number') {
          mapRef.current?.fit(boundsCorners(b));
        }
      } catch {}
    } else if (params.editMeadow) {
      const m = meadows.find((x) => x.id === params.editMeadow);
      if (m) {
        setEditMeadowId(m.id);
        setDrawStart(m.polygon);
        setDraft(m.polygon);
        setMode('draw');
        if (m.polygon.length) mapRef.current?.fit(m.polygon);
      }
    } else if (params.placeTree) {
      const t = trees.find((x) => x.id === params.placeTree);
      setPlaceTreeId(params.placeTree);
      setMode('place');
      if (t?.lat != null) mapRef.current?.flyTo({ lat: t.lat, lng: t.lng! }, 19);
    } else if (params.draw) {
      startDraw();
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // nur auf neuen Deep-Link reagieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.t, dataLoaded]);

  // Letzte Kartenansicht merken (leise, ohne Neuladen)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onView = (v: MapViewState) => {
    setView(v);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setSetting('lastMapView', JSON.stringify({ lat: v.lat, lng: v.lng, zoom: v.zoom, bounds: v.bounds }), true), 800);
  };

  function resetMode() {
    gpsCancel.current = true;
    setMode('view');
    setDraft([]);
    setDrawStart([]);
    setEditMeadowId(null);
    setPlaceTreeId(null);
    setGps(null);
  }

  function startDraw() {
    setSelectedId(null);
    setEditMeadowId(null);
    setDrawStart([]);
    setDraft([]);
    setMode('draw');
  }

  function startPlace() {
    setSelectedId(null);
    setPlaceTreeId(null);
    setGps(null);
    setMode('place');
    if (user) mapRef.current?.flyTo({ lat: user.lat, lng: user.lng }, 19);
  }

  async function runGpsAveraging() {
    gpsCancel.current = false;
    setGps({ running: true, samples: 0 });
    const result = await averagedFix(GPS_AVG_MS, (f, n) => setGps({ running: true, samples: n, last: f }), () => gpsCancel.current);
    if (gpsCancel.current) return;
    if (!result) {
      setGps(null);
      Alert.alert('GPS', 'Keine Position empfangen. Bitte Standortfreigabe prüfen oder den Baum manuell auf dem Luftbild setzen.');
      return;
    }
    setGps({ running: false, samples: 0, result });
    mapRef.current?.flyTo({ lat: result.lat, lng: result.lng }, 20);
  }

  async function confirmPlace() {
    if (!view) return;
    const center = { lat: view.lat, lng: view.lng };
    // Wurde das Fadenkreuz nach der GPS-Mittelung nicht verschoben, gilt die Position als GPS-Messung
    const fromGps = gps?.result && distance(center, gps.result) < 0.6;
    const pos = {
      lat: center.lat,
      lng: center.lng,
      position_source: fromGps ? ('gps' as const) : ('manual' as const),
      gps_accuracy: fromGps ? Math.round(gps!.result!.accuracy * 10) / 10 : null,
    };
    if (placeTreeId) {
      // Position ändern und die Fläche neu bestimmen (liegt der Punkt in einer eigenen/bearbeitbaren Fläche)
      await moveTree(placeTreeId, pos);
      const id = placeTreeId;
      resetMode();
      router.navigate(`/tree/${id}`);
      return;
    }
    const id = await createTree(pos);
    resetMode();
    router.push(`/tree/${id}?isNew=1`);
  }

  async function finishDraw() {
    if (draft.length < 3) return;
    if (editMeadowId) {
      await updateMeadow(editMeadowId, { polygon: draft });
      const id = editMeadowId;
      resetMode();
      router.navigate(`/meadow/${id}`);
      return;
    }
    const id = await createMeadow(draft);
    resetMode();
    router.push(`/meadow/${id}/edit?isNew=1`);
  }

  function onLongPress(p: LatLng) {
    Alert.alert('Neuer Baum', 'An dieser Stelle einen Baum anlegen?', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Anlegen',
        onPress: async () => {
          const id = await createTree({ lat: p.lat, lng: p.lng, position_source: 'manual' });
          router.push(`/tree/${id}?isNew=1`);
        },
      },
    ]);
  }

  const locate = () => {
    if (user) mapRef.current?.flyTo({ lat: user.lat, lng: user.lng }, Math.max(view?.zoom ?? 18, 18));
    else if (Platform.OS === 'web') Alert.alert('Standort', 'Im Browser ist die Standortanzeige deaktiviert.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#2a2a2a' }}>
      {settings ? (
        <MapView
          ref={mapRef}
          source={source}
          meadows={mapMeadows}
          trees={mapTrees}
          offlineRegions={visibleOfflineRegions}
          mode={mode}
          drawStart={drawStart}
          user={user}
          heading={heading}
          initialView={initialView}
          initialFit={initialFit}
          onTreeTap={(id) => setSelectedId((s) => (s === id ? null : id))}
          onMeadowTap={(id) => router.push(`/meadow/${id}`)}
          onDraw={setDraft}
          onView={onView}
          onLongPress={onLongPress}
        />
      ) : null}

      {/* Kopfzeile mit Hinweis je Modus */}
      <View style={[styles.topBar, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none">
        {mode === 'view' ? (
          <View style={{ gap: space.xs, alignItems: 'flex-start', alignSelf: 'stretch' }} pointerEvents="box-none">
            <Row style={{ justifyContent: 'space-between', alignSelf: 'stretch' }} gap={space.xs}>
              <Pressable
                style={[styles.pill, { flexShrink: 1 }]}
                disabled={!speciesOptions.length}
                accessibilityRole="button"
                accessibilityLabel="Obstart filtern"
                onPress={() => {
                  const all: SpeciesFilter[] = ['all', ...speciesOptions];
                  setSpecies(all[(all.indexOf(species) + 1) % all.length]);
                }}>
                <Icon name={species === 'all' ? 'tree' : speciesDef(species).icon} size={22} color={colors.primary} />
                <Text style={styles.pillText} numberOfLines={1}>
                  {species === 'all' ? '' : `${speciesDef(species).plural}: `}
                  {visibleTrees.length} Bäume · {meadows.length} Flächen
                </Text>
                {speciesOptions.length ? <Icon name="filter-variant" size={20} color={colors.textMuted} /> : null}
              </Pressable>
              <SyncStatusControl variant="map" />
            </Row>
            {settings?.demoMeadowId && meadows.some((m) => m.id === settings.demoMeadowId) ? (
              <Pressable
                style={styles.demoPill}
                accessibilityRole="button"
                accessibilityLabel="Beispielwiese entfernen"
                onPress={() =>
                  confirmDestructive(
                    'Beispielwiese entfernen?',
                    'Die Demo-Wiese und ihre 8 Beispielbäume werden wieder gelöscht.',
                    'Entfernen',
                    async () => {
                      await removeDemoMeadow();
                      toast({ message: 'Beispielwiese entfernt' });
                    },
                  )
                }>
                <Icon name="sprout" size={17} color={colors.primaryDark} />
                <Text style={styles.offlinePillText}>Beispielwiese · Entfernen ×</Text>
              </Pressable>
            ) : null}
            {Platform.OS !== 'web' && showOfflineOverlay ? (
              <Pressable
                style={[styles.offlinePill, sourceOfflineRegions.length === 0 && styles.offlinePillWarn]}
                accessibilityRole="button"
                accessibilityLabel="Offline-Karten öffnen"
                onPress={() => router.push('/offline-maps')}>
                <Icon
                  name={sourceOfflineRegions.length > 0 ? 'map-check-outline' : 'alert-circle-outline'}
                  size={18}
                  color={sourceOfflineRegions.length > 0 ? colors.primaryDark : colors.warn}
                />
                <Text style={[styles.offlinePillText, sourceOfflineRegions.length === 0 && { color: colors.warn }]}>
                  {sourceOfflineRegions.length > 0
                    ? `Offline-Gebiete (${sourceOfflineRegions.length})`
                    : `Keine Offline-Gebiete für ${source.name}`}
                </Text>
              </Pressable>
            ) : null}
            {heading != null ? (
              <View style={styles.compassPill} accessibilityLabel={`Blickrichtung ${formatHeading(heading)}`}>
                <View style={{ transform: [{ rotate: `${heading}deg` }] }}>
                  <Icon name="navigation" size={17} color={colors.info} />
                </View>
                <Text style={styles.compassText}>{formatHeading(heading)}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={[styles.hintBox]}>
            <Text style={styles.hintTitle}>{mode === 'place' ? (placeTreeId ? 'Baumposition korrigieren' : 'Baum setzen') : editMeadowId ? 'Umriss bearbeiten' : 'Fläche zeichnen'}</Text>
            <Text style={styles.hintText}>
              {mode === 'place'
                ? 'Karte verschieben, bis das Fadenkreuz auf dem Stamm liegt – oder GPS mitteln.'
                : `Ecken antippen oder „Punkt setzen“ am Fadenkreuz. Ecken lassen sich verschieben. ${draft.length} Punkte${draft.length >= 3 ? ' · ' + formatArea(polygonArea(draft)) : ''}`}
            </Text>
          </View>
        )}
      </View>

      {/* Schwebende Kartenknöpfe */}
      <View style={[styles.fabs, { top: insets.top + (mode === 'view' ? 76 : 130) }]}>
        <FabButton icon="crosshairs-gps" label="Zu meinem Standort" onPress={locate} />
        {mode === 'view' ? <FabButton icon="qrcode-scan" label="QR-Plakette scannen" onPress={() => router.push('/scan')} /> : null}
        <FabButton icon="plus" label="Hineinzoomen" onPress={() => mapRef.current?.zoom(1)} />
        <FabButton icon="minus" label="Herauszoomen" onPress={() => mapRef.current?.zoom(-1)} />
        {mode === 'view' && Platform.OS !== 'web' ? (
          <>
            {offlineRegions.length > 0 ? (
              <FabButton
                icon="map-check-outline"
                label={showOfflineOverlay ? 'Offline-Gebiete ausblenden' : 'Offline-Gebiete auf Karte anzeigen'}
                active={showOfflineOverlay}
                onPress={() => setSetting('showOfflineOverlay', !showOfflineOverlay)}
              />
            ) : null}
            <FabButton
              icon="cloud-download-outline"
              label="Offline-Karten verwalten"
              onPress={() => router.push(offlineRegions.length ? '/offline-maps' : '/offline-maps?pick=1')}
            />
          </>
        ) : null}
      </View>

      {/* Untere Leiste */}
      <View style={[styles.bottom]} pointerEvents="box-none">
        {mode === 'view' && selected ? (
          <View style={styles.panel}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <T bold size={font.title} numberOfLines={1}>
                  {selected.varieties || 'Sorte noch nicht erfasst'}
                </T>
                <T muted numberOfLines={1}>
                  Baum {selected.label ?? ''} · {selected.meadow_name ?? 'ohne Fläche'}
                </T>
              </View>
              <StatusBadge status={selected.worst_status} />
            </Row>
            <T muted size={font.small}>
              Letzter Schnitt: {relativeFromNow(selected.last_cut)}
            </T>
            <Row gap={space.sm}>
              <Button title="Schließen" variant="secondary" compact onPress={() => setSelectedId(null)} style={{ flex: 1.2 }} />
              <Button title="Baum öffnen" icon="arrow-right" onPress={() => router.push(`/tree/${selected.id}`)} style={{ flex: 1.8 }} />
            </Row>
          </View>
        ) : null}

        {mode === 'view' && !selected ? (
          <Row gap={space.sm} style={styles.panelFlat}>
            <Button title="Fläche" icon="vector-polygon" variant="secondary" onPress={startDraw} style={{ flex: 1 }} big />
            <Button title="Baum setzen" icon="map-marker-plus" onPress={startPlace} style={{ flex: 1.6 }} big />
          </Row>
        ) : null}

        {mode === 'place' ? (
          <View style={styles.panel}>
            {gps ? (
              <T bold style={{ textAlign: 'center' }}>
                {gps.running
                  ? `GPS wird gemittelt … ${gps.samples} Messungen${gps.last ? ` (±${Math.round(gps.last.accuracy)} m)` : ''}`
                  : `GPS-Mittel: ±${gps.result!.accuracy.toFixed(1)} m – bei Bedarf Fadenkreuz auf dem Luftbild nachjustieren.`}
              </T>
            ) : null}
            {Platform.OS !== 'web' ? (
              <Button title={gps?.running ? 'Messung läuft …' : 'GPS mitteln (8 s)'} icon="satellite-variant" variant="secondary" loading={gps?.running} onPress={runGpsAveraging} />
            ) : null}
            <Row gap={space.sm}>
              <Button title="Abbrechen" variant="secondary" compact onPress={resetMode} style={{ flex: 1.3 }} />
              <Button title={placeTreeId ? 'Position übernehmen' : 'Hier setzen'} icon="check-bold" onPress={confirmPlace} style={{ flex: 1.7 }} big disabled={!view} />
            </Row>
          </View>
        ) : null}

        {mode === 'draw' ? (
          <View style={styles.panel}>
            <Row gap={space.sm}>
              <Button title="Punkt setzen" icon="map-marker-plus-outline" variant="secondary" onPress={() => mapRef.current?.drawAddCenter()} style={{ flex: 1.4 }} />
              <Button title="Zurück" icon="undo" variant="secondary" onPress={() => mapRef.current?.drawUndo()} disabled={!draft.length} style={{ flex: 1 }} />
            </Row>
            <Row gap={space.sm}>
              <Button title="Abbrechen" variant="secondary" compact onPress={resetMode} style={{ flex: 1.3 }} />
              <Button title="Fertig" icon="check-bold" onPress={finishDraw} disabled={draft.length < 3} style={{ flex: 1.7 }} big />
            </Row>
          </View>
        ) : null}
      </View>

      {settings ? (
        <OnboardingModal
          visible={showOnboarding}
          settings={settings}
          onFinished={({ fitPolygon, flyTo }) => {
            setOnboardingManual(false);
            setTimeout(() => {
              if (fitPolygon?.length) mapRef.current?.fit(fitPolygon);
              else if (flyTo) mapRef.current?.flyTo({ lat: flyTo.lat, lng: flyTo.lng }, flyTo.zoom);
            }, 120);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', top: 0, left: space.md, right: space.md, alignItems: 'flex-start' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: space.lg, minHeight: 48, borderWidth: 2, borderColor: colors.text },
  pillText: { fontSize: font.label, fontWeight: '700', color: colors.text, flexShrink: 1 },
  demoPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 34, borderWidth: 1.5, borderColor: colors.primary },
  offlinePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 36, borderWidth: 1.5, borderColor: colors.primary },
  offlinePillWarn: { backgroundColor: colors.warnSoft, borderColor: colors.warn },
  offlinePillText: { fontSize: 14, fontWeight: '700', color: colors.primaryDark },
  compassPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 34, borderWidth: 1.5, borderColor: colors.text },
  compassText: { fontSize: 13, fontWeight: '800', color: colors.text },
  hintBox: { backgroundColor: colors.text, borderRadius: radius.lg, padding: space.md, alignSelf: 'stretch', gap: 2 },
  hintTitle: { color: '#fff', fontSize: font.title, fontWeight: '800' },
  hintText: { color: '#EDE7DA', fontSize: font.small + 1 },
  fabs: { position: 'absolute', right: space.md, gap: space.md },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.md, alignItems: 'center' },
  panel: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md, borderWidth: 2, borderColor: colors.text, width: '100%', maxWidth: 640 },
  panelFlat: { width: '100%', maxWidth: 640 },
});
