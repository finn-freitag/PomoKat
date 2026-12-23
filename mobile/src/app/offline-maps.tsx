import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToast } from '@/components/Toast';
import { Badge, Button, Card, Chip, confirmDestructive, EmptyState, Field, haptic, Icon, Input, KeyValue, Row, Screen, SectionTitle, T } from '@/components/ui';
import {
  clearOfflineRegions,
  deleteOfflineRegion,
  getSettings,
  listMeadows,
  listOfflineRegions,
  listTreeSummaries,
  saveOfflineRegion,
  setSetting,
  updateOfflineRegionStats,
  type MeadowSummary,
  type Settings,
} from '@/db/repo';
import type { OfflineRegion } from '@/domain/types';
import { formatDate, todayIso } from '@/lib/date';
import { goToMap } from '@/lib/nav';
import { useData } from '@/lib/store';
import { MapView } from '@/map/MapView';
import {
  cacheBreakdown,
  clearTileCache,
  countTilesInBounds,
  deleteRegionTiles,
  downloadArea,
  inspectAreaCache,
  type AreaCacheInspection,
  type Bounds,
  type DownloadProgress,
} from '@/map/tileCache';
import { resolveTileSource, TILE_SOURCES, type TileSource } from '@/map/tileSources';
import type { MapHandle, MapOfflineRegion, MapViewState } from '@/map/types';
import { useLivePosition } from '@/services/location';
import { colors, font, radius, space, touch } from '@/theme';
import {
  boundsCorners,
  boundsFromPoints,
  estimateBytes,
  formatBytes,
  formatDimensions,
  insetBounds,
  isRegionComplete,
  isValidTileTemplate,
  MAX_OFFLINE_TILES,
  outerBoundsForInset,
  resolveZoomRange,
  ZOOM_PRESETS,
  type ZoomPresetId,
} from '@pomokat/shared';

const FRAME_INSET_X = 0.08;
const FRAME_INSET_Y = 0.12;
const MEADOW_BUFFER_M = 100;

type TabKey = 'pick' | 'saved';

type ActiveDownload = {
  target: 'picker' | string;
  progress: DownloadProgress;
};

function resolveRegionSource(region: OfflineRegion, settings: Settings): { source: TileSource; settingId: string } | null {
  const builtin = TILE_SOURCES.find((t) => t.id === region.source_id);
  if (builtin) return { source: builtin, settingId: builtin.id };
  if (settings.customTileUrl && isValidTileTemplate(settings.customTileUrl)) {
    const custom = resolveTileSource('custom', settings.customTileUrl);
    if (custom.id === region.source_id) return { source: custom, settingId: 'custom' };
  }
  return null;
}

export default function OfflineMapsScreen() {
  const params = useLocalSearchParams<{ meadowId?: string; pick?: string }>();
  const { data: settings } = useData(getSettings);
  const { data: meadows = [], loading: meadowsLoading } = useData(listMeadows);
  const { data: trees = [] } = useData(() => listTreeSummaries());
  const { data: regions = [] } = useData(listOfflineRegions);

  if (Platform.OS === 'web') {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Offline-Karten' }} />
        <EmptyState
          icon="cloud-off-outline"
          title="Offline-Karten nur in der App"
          text="Im Browser speichert dein Browser Kartenkacheln selbst. In der Android- und iOS-App kannst du hier gezielt Gebiete für den Einsatz ohne Netz herunterladen."
        />
      </Screen>
    );
  }

  if (!settings || meadowsLoading) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Offline-Karten' }} />
        <T muted>Lädt …</T>
      </Screen>
    );
  }

  return (
    <OfflineMapsContent
      settings={settings}
      meadows={meadows}
      trees={trees}
      regions={regions}
      initialMeadowId={params.meadowId}
      initialTab={params.meadowId || params.pick === '1' ? 'pick' : 'saved'}
    />
  );
}

function OfflineMapsContent({
  settings,
  meadows,
  trees,
  regions,
  initialMeadowId,
  initialTab,
}: {
  settings: Settings;
  meadows: MeadowSummary[];
  trees: { id: string; lat: number | null; lng: number | null; label: string | null; worst_status: any; pick_allowed: boolean }[];
  regions: OfflineRegion[];
  initialMeadowId?: string;
  initialTab: TabKey;
}) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const mapRef = useRef<MapHandle>(null);
  const cancelRef = useRef(false);
  const mountedRef = useRef(true);

  const [tab, setTab] = useState<TabKey>(initialTab);
  const [preset, setPreset] = useState<ZoomPresetId>('standard');
  const [view, setView] = useState<MapViewState | null>(null);
  const [selectedMeadowId, setSelectedMeadowId] = useState<string | null>(initialMeadowId ?? null);
  const [regionName, setRegionName] = useState<string>(() => {
    const m = initialMeadowId ? meadows.find((x) => x.id === initialMeadowId) : null;
    return m ? m.name : `Gebiet ${formatDate(todayIso())}`;
  });
  const [inspection, setInspection] = useState<AreaCacheInspection | null>(null);
  const [activeDl, setActiveDl] = useState<ActiveDownload | null>(null);
  const [breakdownTick, setBreakdownTick] = useState(0);
  const [verifyingAll, setVerifyingAll] = useState(false);

  const user = useLivePosition(tab === 'pick' && Platform.OS !== 'web');
  const activeSource = useMemo(() => resolveTileSource(settings.tileSource, settings.customTileUrl), [settings.tileSource, settings.customTileUrl]);

  const bulkSources = useMemo(() => {
    const list: { settingId: string; source: TileSource }[] = TILE_SOURCES.filter((s) => s.allowBulkDownload).map((s) => ({ settingId: s.id, source: s }));
    if (settings.customTileUrl && isValidTileTemplate(settings.customTileUrl)) {
      list.push({ settingId: 'custom', source: resolveTileSource('custom', settings.customTileUrl) });
    }
    return list;
  }, [settings.customTileUrl]);

  const polygonMeadows = useMemo(() => meadows.filter((m) => m.polygon.length >= 3), [meadows]);

  const mapMeadows = useMemo(() => polygonMeadows.map((m) => ({ id: m.id, name: m.name, color: m.color, polygon: m.polygon })), [polygonMeadows]);
  const mapTrees = useMemo(
    () => trees.filter((t) => t.lat != null && t.lng != null).map((t) => ({ id: t.id, lat: t.lat!, lng: t.lng!, label: t.label, status: t.worst_status, pick: t.pick_allowed })),
    [trees],
  );
  const sourceOverlayRegions = useMemo<MapOfflineRegion[]>(
    () =>
      regions
        .filter((r) => r.source_id === activeSource.id)
        .map((r) => ({
          id: r.id,
          name: r.name,
          bounds: { north: r.north, south: r.south, east: r.east, west: r.west },
          complete: isRegionComplete(r),
        })),
    [regions, activeSource.id],
  );

  // Startansicht des Gebiets-Wählers: übergebene Fläche > letzte Kartenansicht > alle Flächen/Bäume
  const initialMapSetup = useMemo(() => {
    if (initialMeadowId) {
      const m = meadows.find((x) => x.id === initialMeadowId);
      if (m && m.polygon.length >= 3) {
        const b = boundsFromPoints(m.polygon, MEADOW_BUFFER_M);
        if (b) {
          const outer = outerBoundsForInset(b, FRAME_INSET_X, FRAME_INSET_Y);
          return { initialView: null, initialFit: boundsCorners(outer), initialFitPadding: 0 };
        }
      }
    }
    if (settings.lastMapView) {
      try {
        const parsed = JSON.parse(settings.lastMapView) as { lat: number; lng: number; zoom: number; bounds?: Bounds };
        if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
          return { initialView: { lat: parsed.lat, lng: parsed.lng, zoom: parsed.zoom || 15 }, initialFit: undefined, initialFitPadding: undefined };
        }
      } catch {}
    }
    const pts = [...polygonMeadows.flatMap((m) => m.polygon), ...mapTrees.map((t) => ({ lat: t.lat, lng: t.lng }))];
    return { initialView: null, initialFit: pts.length ? pts : undefined, initialFitPadding: 40 };
    // bewusst nur einmal beim Öffnen festlegen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelRef.current = true;
    };
  }, []);

  const refreshBreakdown = useCallback(() => {
    setBreakdownTick((n) => n + 1);
  }, []);

  const breakdown = useMemo(() => {
    void breakdownTick;
    return cacheBreakdown(regions);
  }, [regions, breakdownTick]);

  // Exakte Bounds innerhalb des sichtbaren Auswahlrahmens
  const selectedBounds = useMemo(() => (view?.bounds ? insetBounds(view.bounds, FRAME_INSET_X, FRAME_INSET_Y) : null), [view]);
  const zoomRange = useMemo(() => resolveZoomRange(preset, activeSource.maxNativeZoom), [preset, activeSource.maxNativeZoom]);

  const rawTileCount = useMemo(
    () => (selectedBounds ? countTilesInBounds(selectedBounds, zoomRange.minZoom, zoomRange.maxZoom) : 0),
    [selectedBounds, zoomRange.minZoom, zoomRange.maxZoom],
  );
  const tooLarge = rawTileCount > MAX_OFFLINE_TILES;

  // Prüft lokale Kacheln auf der Festplatte für den aktuell gewählten Ausschnitt
  useEffect(() => {
    if (!selectedBounds || activeDl || tooLarge) return;
    const timer = setTimeout(() => {
      const res = inspectAreaCache(activeSource, selectedBounds, zoomRange.minZoom, zoomRange.maxZoom);
      if (mountedRef.current) setInspection(res);
    }, 80);
    return () => clearTimeout(timer);
  }, [selectedBounds, activeSource, zoomRange.minZoom, zoomRange.maxZoom, tooLarge, activeDl, regions]);

  function focusMeadowInFrame(m: MeadowSummary) {
    const b = boundsFromPoints(m.polygon, MEADOW_BUFFER_M);
    if (!b) return;
    const outer = outerBoundsForInset(b, FRAME_INSET_X, FRAME_INSET_Y);
    mapRef.current?.fit(boundsCorners(outer), 0);
    setSelectedMeadowId(m.id);
    setRegionName(m.name);
  }

  function focusLastMapView() {
    try {
      const parsed = JSON.parse(settings.lastMapView) as { lat?: number; lng?: number; zoom?: number; bounds?: Bounds };
      if (parsed.bounds) {
        mapRef.current?.fit(boundsCorners(parsed.bounds), 0);
        setSelectedMeadowId(null);
        return;
      }
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        mapRef.current?.flyTo({ lat: parsed.lat, lng: parsed.lng }, parsed.zoom ?? 16);
        setSelectedMeadowId(null);
      }
    } catch {}
  }

  function focusUserLocation() {
    if (!user) return;
    mapRef.current?.flyTo({ lat: user.lat, lng: user.lng }, 16);
    setSelectedMeadowId(null);
  }

  async function startPickerDownload() {
    if (!selectedBounds || !activeSource.allowBulkDownload || tooLarge || activeDl) return;
    const name = regionName.trim() || `Gebiet ${formatDate(todayIso())}`;
    cancelRef.current = false;
    setActiveDl({
      target: 'picker',
      progress: { done: 0, total: rawTileCount, downloaded: 0, skipped: 0, failed: 0 },
    });

    const result = await downloadArea(
      activeSource,
      selectedBounds,
      zoomRange.minZoom,
      zoomRange.maxZoom,
      (progress) => {
        if (mountedRef.current) setActiveDl({ target: 'picker', progress });
      },
      () => cancelRef.current,
    );

    if (!mountedRef.current) return;
    const wasCancelled = cancelRef.current;
    const verified = inspectAreaCache(activeSource, selectedBounds, zoomRange.minZoom, zoomRange.maxZoom);
    setActiveDl(null);
    setInspection(verified);

    if (verified.cached > 0 || !wasCancelled) {
      await saveOfflineRegion({
        name,
        source_id: activeSource.id,
        source_name: activeSource.name,
        ...selectedBounds,
        min_zoom: zoomRange.minZoom,
        max_zoom: zoomRange.maxZoom,
        tile_count: verified.total,
        cached_count: verified.cached,
        bytes: verified.bytes,
        meadow_id: selectedMeadowId,
      });
      if (mountedRef.current) refreshBreakdown();

      if (wasCancelled) {
        haptic('warning');
        toast({ message: `Abgebrochen – ${verified.cached} / ${verified.total} Kacheln lokal gespeichert.` });
      } else if (result.failed > 0) {
        haptic('warning');
        toast({ message: `Teilweise geladen: ${verified.cached} / ${verified.total} Kacheln (${result.failed} Fehler).` });
      } else {
        haptic('success');
        toast({ message: `„${name}“ offline gespeichert (${formatBytes(verified.bytes)}).` });
        setTab('saved');
      }
    } else {
      toast({ message: 'Download abgebrochen.' });
    }
  }

  async function verifyOrResumeRegion(region: OfflineRegion) {
    if (activeDl) return;
    const before = inspectAreaCache(region.source_id, region, region.min_zoom, region.max_zoom);
    await updateOfflineRegionStats(region.id, {
      tile_count: before.total,
      cached_count: before.cached,
      bytes: before.bytes,
    });

    if (before.missing === 0) {
      haptic('success');
      toast({ message: `„${region.name}“ geprüft: alle ${before.total} Kacheln vorhanden (${formatBytes(before.bytes)}).` });
      return;
    }

    const resolved = resolveRegionSource(region, settings);
    if (!resolved || !resolved.source.allowBulkDownload) {
      toast({ message: `${before.missing} Kacheln fehlen, aber die Quelle „${region.source_name}“ kann nicht nachgeladen werden.` });
      return;
    }

    cancelRef.current = false;
    setActiveDl({
      target: region.id,
      progress: { done: 0, total: before.total, downloaded: 0, skipped: 0, failed: 0 },
    });

    const result = await downloadArea(
      resolved.source,
      region,
      region.min_zoom,
      region.max_zoom,
      (progress) => {
        if (mountedRef.current) setActiveDl({ target: region.id, progress });
      },
      () => cancelRef.current,
    );

    if (!mountedRef.current) return;
    const wasCancelled = cancelRef.current;
    const after = inspectAreaCache(resolved.source, region, region.min_zoom, region.max_zoom);
    setActiveDl(null);

    await updateOfflineRegionStats(region.id, {
      tile_count: after.total,
      cached_count: after.cached,
      bytes: after.bytes,
    });
    if (mountedRef.current) refreshBreakdown();

    if (wasCancelled) {
      haptic('warning');
      toast({ message: `Abgebrochen – ${after.cached} / ${after.total} Kacheln lokal.` });
    } else if (after.missing === 0) {
      haptic('success');
      toast({ message: `„${region.name}“ vollständig offline (${formatBytes(after.bytes)}).` });
    } else {
      haptic('warning');
      toast({ message: `${after.cached} / ${after.total} Kacheln gespeichert (${result.failed} fehlgeschlagen).` });
    }
  }

  async function verifyAllRegions() {
    if (activeDl || verifyingAll) return;
    setVerifyingAll(true);
    try {
      for (const r of regions) {
        const res = inspectAreaCache(r.source_id, r, r.min_zoom, r.max_zoom);
        await updateOfflineRegionStats(r.id, {
          tile_count: res.total,
          cached_count: res.cached,
          bytes: res.bytes,
        });
      }
      if (mountedRef.current) {
        refreshBreakdown();
        toast({ message: `${regions.length} Offline-Gebiete geprüft.` });
      }
    } finally {
      if (mountedRef.current) setVerifyingAll(false);
    }
  }

  function removeRegion(region: OfflineRegion) {
    if (activeDl) return;
    confirmDestructive(
      'Offline-Gebiet löschen?',
      `„${region.name}“ und seine nicht anderweitig genutzten Kacheln (${formatBytes(region.bytes)}) werden vom Gerät entfernt.`,
      'Löschen',
      async () => {
        const keep = regions.filter((r) => r.id !== region.id);
        deleteRegionTiles(region.source_id, region, region.min_zoom, region.max_zoom, keep);
        await deleteOfflineRegion(region.id);
        if (mountedRef.current) {
          refreshBreakdown();
          toast({ message: `„${region.name}“ gelöscht.` });
        }
      },
    );
  }

  function clearAllCache() {
    if (activeDl) return;
    confirmDestructive(
      'Gesamten Karten-Cache leeren?',
      `Alle lokal gespeicherten Kacheln (${formatBytes(breakdown.totalBytes)}) und ${regions.length} gespeicherte Offline-Gebiete werden gelöscht.`,
      'Alles leeren',
      async () => {
        clearTileCache();
        await clearOfflineRegions();
        if (mountedRef.current) {
          refreshBreakdown();
          setInspection((cur) => (cur ? { ...cur, cached: 0, missing: cur.total, bytes: 0 } : null));
          toast({ message: 'Karten-Cache geleert.' });
        }
      },
    );
  }

  const pickerBusy = activeDl?.target === 'picker';

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ title: 'Offline-Karten' }} />

      {/* Zwei klare Arbeitsbereiche: Gebiet laden vs. Gespeicherte Gebiete */}
      <View style={styles.segmentWrap}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'pick' }}
          disabled={!!activeDl}
          onPress={() => {
            haptic();
            setTab('pick');
          }}
          style={[styles.segmentBtn, tab === 'pick' && styles.segmentActive, !!activeDl && tab !== 'pick' && { opacity: 0.45 }]}>
          <Icon name="map-plus" size={22} color={tab === 'pick' ? '#fff' : colors.text} />
          <Text style={[styles.segmentText, tab === 'pick' && styles.segmentTextActive]}>Gebiet laden</Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'saved' }}
          disabled={!!activeDl}
          onPress={() => {
            haptic();
            setTab('saved');
          }}
          style={[styles.segmentBtn, tab === 'saved' && styles.segmentActive, !!activeDl && tab !== 'saved' && { opacity: 0.45 }]}>
          <Icon name="map-check-outline" size={22} color={tab === 'saved' ? '#fff' : colors.text} />
          <Text style={[styles.segmentText, tab === 'saved' && styles.segmentTextActive]}>Gespeichert ({regions.length})</Text>
        </Pressable>
      </View>

      {tab === 'pick' ? (
        <View style={{ flex: 1 }}>
          {/* Schnellauswahl-Leiste: Flächen, Standort, letzter Ausschnitt */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.quickBar}
            contentContainerStyle={styles.quickBarContent}>
            {user ? <Chip label="Mein Standort" icon="crosshairs-gps" onPress={focusUserLocation} /> : null}
            {settings.lastMapView ? <Chip label="Aktuelle Karte" icon="map-outline" onPress={focusLastMapView} /> : null}
            {polygonMeadows.map((m) => (
              <Chip
                key={m.id}
                label={m.name}
                icon="vector-polygon"
                selected={selectedMeadowId === m.id}
                onPress={() => focusMeadowInFrame(m)}
              />
            ))}
          </ScrollView>

          {/* Interaktive Karte mit exaktem Auswahlrahmen */}
          <View style={styles.mapWrap}>
            <MapView
              ref={mapRef}
              source={activeSource}
              meadows={mapMeadows}
              trees={mapTrees}
              offlineRegions={sourceOverlayRegions}
              mode="view"
              user={user}
              initialView={initialMapSetup.initialView}
              initialFit={initialMapSetup.initialFit}
              initialFitPadding={initialMapSetup.initialFitPadding}
              onView={setView}
            />

            {/* Auswahlrahmen (exakt entsprechend FRAME_INSET_X / FRAME_INSET_Y) */}
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[styles.mask, { top: 0, left: 0, right: 0, height: `${FRAME_INSET_Y * 100}%` }]} />
              <View style={[styles.mask, { bottom: 0, left: 0, right: 0, height: `${FRAME_INSET_Y * 100}%` }]} />
              <View style={[styles.mask, { top: `${FRAME_INSET_Y * 100}%`, bottom: `${FRAME_INSET_Y * 100}%`, left: 0, width: `${FRAME_INSET_X * 100}%` }]} />
              <View style={[styles.mask, { top: `${FRAME_INSET_Y * 100}%`, bottom: `${FRAME_INSET_Y * 100}%`, right: 0, width: `${FRAME_INSET_X * 100}%` }]} />
              <View
                style={[
                  styles.frameBox,
                  {
                    top: `${FRAME_INSET_Y * 100}%`,
                    bottom: `${FRAME_INSET_Y * 100}%`,
                    left: `${FRAME_INSET_X * 100}%`,
                    right: `${FRAME_INSET_X * 100}%`,
                    borderColor: tooLarge ? colors.accent : '#FFFFFF',
                  },
                ]}>
                <View style={[styles.corner, styles.cornerTL, { borderColor: tooLarge ? colors.accent : '#9FD67F' }]} />
                <View style={[styles.corner, styles.cornerTR, { borderColor: tooLarge ? colors.accent : '#9FD67F' }]} />
                <View style={[styles.corner, styles.cornerBL, { borderColor: tooLarge ? colors.accent : '#9FD67F' }]} />
                <View style={[styles.corner, styles.cornerBR, { borderColor: tooLarge ? colors.accent : '#9FD67F' }]} />
              </View>
            </View>

            {/* Kompakte Anzeige oben auf der Karte: Maße / Warnung */}
            {selectedBounds ? (
              <View pointerEvents="none" style={styles.mapTopPillWrap}>
                <View style={[styles.mapPill, tooLarge && { backgroundColor: colors.accent }]}>
                  <Icon name={tooLarge ? 'alert-outline' : 'selection-drag'} size={18} color="#fff" />
                  <Text style={styles.mapPillText}>
                    {tooLarge ? `Zu groß (${rawTileCount.toLocaleString('de-DE')} Kacheln)` : formatDimensions(selectedBounds)}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Kompakte Zoom-Knöpfe rechts */}
            <View style={styles.mapZooms}>
              <Pressable accessibilityRole="button" accessibilityLabel="Hineinzoomen" style={styles.miniFab} onPress={() => mapRef.current?.zoom(1)}>
                <Icon name="plus" size={26} color={colors.text} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Herauszoomen" style={styles.miniFab} onPress={() => mapRef.current?.zoom(-1)}>
                <Icon name="minus" size={26} color={colors.text} />
              </Pressable>
            </View>
          </View>

          {/* Konfigurations- und Download-Leiste */}
          <ScrollView
            style={styles.sheet}
            contentContainerStyle={[styles.sheetContent, { paddingBottom: insets.bottom + space.lg }]}
            keyboardShouldPersistTaps="handled">
            {/* Quellen-Status / Schnellwechsel bei Quellen ohne Bulk-Download */}
            {!activeSource.allowBulkDownload ? (
              <View style={styles.warnBox}>
                <Row gap={space.sm}>
                  <Icon name="alert-circle-outline" size={22} color={colors.warn} />
                  <T bold size={font.small} style={{ color: colors.warn, flex: 1 }}>
                    „{activeSource.name}“ erlaubt keinen Gebiets-Download
                  </T>
                </Row>
                <T size={font.small} muted>
                  Wähle eine amtliche Open-Data-Quelle für Offline-Gebiete (wird für die Karte aktiviert):
                </T>
                <Row wrap gap={space.sm}>
                  {bulkSources.map((b) => (
                    <Chip
                      key={b.settingId}
                      label={b.source.name}
                      icon="layers-outline"
                      onPress={() => setSetting('tileSource', b.settingId)}
                    />
                  ))}
                </Row>
              </View>
            ) : (
              <View style={{ gap: space.xs }}>
                <Row gap={space.xs}>
                  <Icon name="layers-outline" size={20} color={colors.primary} />
                  <T bold size={font.small}>
                    {activeSource.name}
                  </T>
                </Row>
                {bulkSources.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
                    {bulkSources.map((b) => {
                      const isSel = b.source.id === activeSource.id;
                      return (
                        <Pressable
                          key={b.settingId}
                          disabled={!!activeDl}
                          onPress={() => {
                            haptic();
                            setSetting('tileSource', b.settingId);
                          }}
                          style={[styles.tinySourceBtn, isSel && styles.tinySourceBtnActive]}>
                          <Text style={[styles.tinySourceText, isSel && styles.tinySourceTextActive]}>
                            {b.source.shortName ?? (b.settingId === 'custom' ? 'Eigene' : b.source.name)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
              </View>
            )}

            {/* Detailstufe */}
            <View style={{ gap: space.xs }}>
              <T bold size={font.small}>
                Detailstufe (Zoom {zoomRange.minZoom}–{zoomRange.maxZoom})
              </T>
              <Row gap={space.sm}>
                {ZOOM_PRESETS.map((p) => {
                  const r = resolveZoomRange(p.id, activeSource.maxNativeZoom);
                  const sel = preset === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      disabled={!!activeDl}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: sel }}
                      onPress={() => {
                        haptic();
                        setPreset(p.id);
                      }}
                      style={[styles.presetCard, sel && styles.presetCardActive]}>
                      <Text style={[styles.presetTitle, sel && { color: colors.primaryDark }]}>{p.label}</Text>
                      <Text style={styles.presetZoom}>
                        z{r.minZoom}–{r.maxZoom}
                      </Text>
                    </Pressable>
                  );
                })}
              </Row>
            </View>

            {/* Vorschau: Kacheln, bereits gecacht, geschätzter Download */}
            {selectedBounds ? (
              tooLarge ? (
                <View style={styles.errorBox}>
                  <T size={font.small} style={{ color: colors.accent, fontWeight: '700' }}>
                    Ausschnitt zu groß: {rawTileCount.toLocaleString('de-DE')} Kacheln (max. {MAX_OFFLINE_TILES.toLocaleString('de-DE')}). Bitte weiter hineinzoomen oder niedrigere Detailstufe wählen.
                  </T>
                </View>
              ) : inspection ? (
                <View style={styles.summaryBox}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T size={font.small} muted>
                      Auswahl ({formatDimensions(selectedBounds)})
                    </T>
                    <T size={font.small} bold>
                      {inspection.total.toLocaleString('de-DE')} Kacheln
                    </T>
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T size={font.small} style={{ color: colors.primary }}>
                      Bereits lokal: {inspection.cached.toLocaleString('de-DE')}
                    </T>
                    <T size={font.small} bold>
                      {inspection.missing > 0
                        ? `Zu laden: ${inspection.missing.toLocaleString('de-DE')} (~${formatBytes(estimateBytes(inspection.missing))})`
                        : 'Komplett lokal vorhanden'}
                    </T>
                  </Row>
                </View>
              ) : null
            ) : null}

            {/* Gebietsname */}
            <Field label="Name des Gebiets">
              <Input
                value={regionName}
                onChangeText={setRegionName}
                editable={!activeDl}
                placeholder="z. B. Südhang oder Gemarkung"
              />
            </Field>

            {/* Fortschritt oder Start-Button */}
            {pickerBusy && activeDl ? (
              <DownloadProgressBox progress={activeDl.progress} onCancel={() => (cancelRef.current = true)} />
            ) : (
              <Button
                title={
                  inspection && inspection.missing === 0 && inspection.total > 0
                    ? 'Als Offline-Gebiet speichern'
                    : `Gebiet herunterladen${inspection && !tooLarge ? ` (~${formatBytes(estimateBytes(inspection.missing))})` : ''}`
                }
                icon={inspection && inspection.missing === 0 && inspection.total > 0 ? 'check-bold' : 'cloud-download-outline'}
                big
                disabled={!selectedBounds || !activeSource.allowBulkDownload || tooLarge || rawTileCount === 0 || !!activeDl}
                onPress={startPickerDownload}
              />
            )}
          </ScrollView>
        </View>
      ) : (
        <Screen>
          {regions.length === 0 ? (
            <EmptyState
              icon="map-marker-radius-outline"
              title="Noch keine Offline-Gebiete"
              text="Wähle eine Fläche oder einen Kartenausschnitt aus, um Luftbilder gezielt für den Einsatz ohne Netz zu speichern."
              action={<Button title="Gebiet auswählen & laden" icon="map-plus" big onPress={() => setTab('pick')} />}
            />
          ) : (
            <View style={{ gap: space.md }}>
              {regions.map((r) => {
                const complete = isRegionComplete(r);
                const diffSource = r.source_id !== activeSource.id;
                const resolved = resolveRegionSource(r, settings);
                const isBusy = activeDl?.target === r.id;
                return (
                  <Card key={r.id}>
                    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <T bold size={font.title}>
                          {r.name}
                        </T>
                        <Row wrap gap={space.xs}>
                          <Badge
                            label={complete ? 'Vollständig offline' : `Unvollständig: ${r.cached_count} / ${r.tile_count}`}
                            color={complete ? colors.primary : colors.warn}
                            bg={complete ? colors.primarySoft : colors.warnSoft}
                            icon={complete ? 'check-circle-outline' : 'alert-circle-outline'}
                          />
                          <Badge label={r.source_name} color={colors.info} bg={colors.infoSoft} icon="layers-outline" />
                        </Row>
                      </View>
                    </Row>

                    {diffSource ? (
                      <View style={styles.diffSourceRow}>
                        <T size={font.small} style={{ color: colors.warn, flex: 1 }}>
                          Aktive Karte nutzt „{activeSource.name}“ – dieses Gebiet ist für „{r.source_name}“.
                        </T>
                        {resolved ? (
                          <Pressable
                            onPress={() => {
                              haptic();
                              setSetting('tileSource', resolved.settingId);
                              toast({ message: `Kartenquelle auf „${resolved.source.name}“ umgestellt.` });
                            }}
                            style={styles.activateBtn}>
                            <Text style={styles.activateBtnText}>Aktivieren</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}

                    <T muted size={font.small}>
                      Zoom {r.min_zoom}–{r.max_zoom} · {formatDimensions(r)} · {formatBytes(r.bytes)} · {formatDate(r.updated_at)}
                    </T>

                    {isBusy && activeDl ? (
                      <DownloadProgressBox progress={activeDl.progress} onCancel={() => (cancelRef.current = true)} />
                    ) : (
                      <Row gap={space.sm} style={{ marginTop: space.xs }}>
                        <Button
                          title="Karte"
                          icon="map-search-outline"
                          variant="secondary"
                          compact
                          disabled={!!activeDl}
                          style={{ flex: 1 }}
                          onPress={() =>
                            goToMap({
                              focusBounds: JSON.stringify({ north: r.north, south: r.south, east: r.east, west: r.west }),
                              showOffline: '1',
                            })
                          }
                        />
                        <Button
                          title={complete ? 'Prüfen' : 'Fehlende laden'}
                          icon={complete ? 'check-decagram-outline' : 'download'}
                          variant={complete ? 'secondary' : 'primary'}
                          compact
                          disabled={!!activeDl}
                          style={{ flex: 1.4 }}
                          onPress={() => verifyOrResumeRegion(r)}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${r.name} löschen`}
                          disabled={!!activeDl}
                          onPress={() => removeRegion(r)}
                          style={({ pressed }) => [styles.deleteIconBtn, pressed && { opacity: 0.7 }, !!activeDl && { opacity: 0.4 }]}>
                          <Icon name="trash-can-outline" size={24} color={colors.accent} />
                        </Pressable>
                      </Row>
                    )}
                  </Card>
                );
              })}
            </View>
          )}

          {/* Speicher-Übersicht & Cache-Verwaltung */}
          <SectionTitle>Speicher auf dem Gerät</SectionTitle>
          <Card>
            <KeyValue k="Gesamter Karten-Cache" v={formatBytes(breakdown.totalBytes)} />
            <KeyValue k="Gespeicherte Offline-Gebiete" v={formatBytes(breakdown.regionsBytes)} />
            <KeyValue k="Automatischer Ansicht-Cache" v={formatBytes(breakdown.otherBytes)} />
            <T muted size={font.small}>
              Beim normalen Verschieben der Karte werden angesehene Kacheln zusätzlich automatisch zwischengespeichert.
            </T>
            {regions.length > 0 ? (
              <Button
                title="Alle Gebiete prüfen"
                icon="refresh"
                variant="secondary"
                loading={verifyingAll}
                disabled={!!activeDl}
                onPress={verifyAllRegions}
              />
            ) : null}
            <Button
              title="Gesamten Cache leeren"
              icon="delete-sweep-outline"
              variant="danger"
              disabled={!!activeDl || (breakdown.totalBytes === 0 && regions.length === 0)}
              onPress={clearAllCache}
            />
          </Card>
        </Screen>
      )}
    </View>
  );
}

function DownloadProgressBox({ progress, onCancel }: { progress: DownloadProgress; onCancel: () => void }) {
  const pct = progress.total > 0 ? Math.min(100, (progress.done / progress.total) * 100) : 0;
  return (
    <View style={styles.progressBox}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T bold>
          Lade Kacheln … {progress.done} / {progress.total}
        </T>
        <T bold size={font.small} style={{ color: colors.primary }}>
          {Math.round(pct)} %
        </T>
      </Row>
      <View style={styles.progressTrack}>
        <View style={[styles.progressBar, { width: `${pct}%` }]} />
      </View>
      <T muted size={font.small}>
        Neu: {progress.downloaded} · Bereits lokal: {progress.skipped}
        {progress.failed > 0 ? ` · Fehler: ${progress.failed}` : ''}
      </T>
      <Button title="Abbrechen" icon="close" variant="secondary" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  segmentWrap: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
  },
  segmentActive: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  segmentText: { fontSize: font.label, fontWeight: '700', color: colors.text },
  segmentTextActive: { color: '#fff' },
  quickBar: { flexGrow: 0, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border },
  quickBarContent: { paddingHorizontal: space.md, paddingVertical: space.sm, gap: space.sm, alignItems: 'center' },
  mapWrap: { flex: 1, minHeight: 220, backgroundColor: '#2a2a2a', position: 'relative' },
  mask: { position: 'absolute', backgroundColor: 'rgba(22, 19, 15, 0.42)' },
  frameBox: { position: 'absolute', borderWidth: 2 },
  corner: { position: 'absolute', width: 22, height: 22 },
  cornerTL: { top: -3, left: -3, borderTopWidth: 5, borderLeftWidth: 5 },
  cornerTR: { top: -3, right: -3, borderTopWidth: 5, borderRightWidth: 5 },
  cornerBL: { bottom: -3, left: -3, borderBottomWidth: 5, borderLeftWidth: 5 },
  cornerBR: { bottom: -3, right: -3, borderBottomWidth: 5, borderRightWidth: 5 },
  mapTopPillWrap: { position: 'absolute', top: space.sm, left: space.sm, right: space.sm, alignItems: 'center' },
  mapPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(22, 19, 15, 0.85)',
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  mapPillText: { color: '#fff', fontSize: font.small, fontWeight: '700' },
  mapZooms: { position: 'absolute', right: space.sm, bottom: space.sm, gap: space.xs },
  miniFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  sheet: {
    maxHeight: '50%',
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderTopColor: colors.border,
  },
  sheetContent: { padding: space.md, gap: space.md },
  warnBox: {
    backgroundColor: colors.warnSoft,
    borderColor: colors.warn,
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
  },
  errorBox: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: space.md,
  },
  summaryBox: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  presetCard: {
    flex: 1,
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
  },
  presetCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  presetTitle: { fontSize: font.small, fontWeight: '800', color: colors.text },
  presetZoom: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  tinySourceBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  tinySourceBtnActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tinySourceText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  tinySourceTextActive: { color: colors.primaryDark },
  progressBox: { gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  progressTrack: { height: 12, backgroundColor: colors.surfaceAlt, borderRadius: 6, overflow: 'hidden' },
  progressBar: { height: '100%', backgroundColor: colors.primary },
  diffSourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.warnSoft,
    borderRadius: radius.sm,
    padding: space.sm,
  },
  activateBtn: {
    paddingHorizontal: space.md,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.warn,
  },
  activateBtnText: { color: '#fff', fontWeight: '700', fontSize: font.small },
  deleteIconBtn: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
