'use client';

import 'leaflet/dist/leaflet.css';

import type * as Leaflet from 'leaflet';
import { useEffect, useRef } from 'react';

import { clusterTrees, resolveTileSource, STATUS_MARKER_COLORS, tileUrl, type DeterminationStatus, type LatLng } from '@pomokat/shared';

export type MapTree = { id: string; lat: number; lng: number; label: string | null; status: DeterminationStatus | null; pick?: boolean; selected?: boolean; title?: string; /** Öffentliche Seiten: Klick öffnet diese Seite */ href?: string };
export type MapMeadow = { id: string; name: string; color: string; polygon: LatLng[] };
export type MapMarker = { lat: number; lng: number; title: string; /** Klick öffnet diese Seite */ href?: string };
export type MapMode = 'view' | 'place' | 'draw';

type Props = {
  tileSource: string;
  customTileUrl?: string;
  meadows: MapMeadow[];
  trees: MapTree[];
  /** Zusätzliche einfache Marker (z. B. ungefähre Flächenmittelpunkte auf öffentlichen Seiten). */
  markers?: MapMarker[];
  mode?: MapMode;
  drawStart?: LatLng[];
  /** Erhöhen, um den Entwurf auf drawStart zurückzusetzen – auch wenn drawStart gleich bleibt. */
  drawRevision?: number;
  /** Ändert sich der Schlüssel, wird erneut auf die Daten gezoomt. */
  fitKey?: string;
  className?: string;
  onTreeClick?: (id: string) => void;
  onMeadowClick?: (id: string) => void;
  onMapClick?: (p: LatLng) => void;
  onDraw?: (points: LatLng[]) => void;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Luftbildkarte mit denselben Kachelquellen wie die App (inkl. WMS-DOPs).
 * Marker sind nach Bestimmungsstatus eingefärbt; ein roter Punkt kennzeichnet Selbstpflücken.
 */
export default function LeafletMap(props: Props) {
  const el = useRef<HTMLDivElement>(null);
  const state = useRef<{ L: typeof Leaflet; map: Leaflet.Map; tiles?: Leaflet.Layer; data: Leaflet.LayerGroup; draw: Leaflet.LayerGroup; fitted?: string } | null>(null);
  const draft = useRef<LatLng[]>([]);
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  });

  // Karte einmalig anlegen
  useEffect(() => {
    let disposed = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (disposed || !el.current) return;
      const map = L.map(el.current, { zoomControl: true, maxZoom: 22, zoomSnap: 0.5 }).setView([51.1657, 10.4515], 6);
      map.attributionControl.setPrefix('');
      map.createPane('meadowLabels').style.zIndex = '450';
      map.getPane('meadowLabels')!.style.pointerEvents = 'none';
      const data = L.layerGroup().addTo(map);
      const draw = L.layerGroup().addTo(map);
      state.current = { L, map, data, draw };
      map.on('click', (e: Leaflet.LeafletMouseEvent) => {
        const p = propsRef.current;
        const pt = { lat: e.latlng.lat, lng: e.latlng.lng };
        if (p.mode === 'draw') {
          draft.current = [...draft.current, pt];
          renderDraft(true);
        } else p.onMapClick?.(pt);
      });
      map.on('moveend', () => renderData());
      renderTiles();
      renderData();
      renderDraft(false); // vorhandener Umriss (Bearbeiten), falls drawStart schon gesetzt ist
      fit();
    })();
    return () => {
      disposed = true;
      state.current?.map.remove();
      state.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function renderTiles() {
    const s = state.current;
    if (!s) return;
    const { L, map } = s;
    const src = resolveTileSource(propsRef.current.tileSource, propsRef.current.customTileUrl ?? '');
    if (s.tiles) map.removeLayer(s.tiles);
    const Layer = L.TileLayer.extend({
      getTileUrl(coords: { x: number; y: number; z: number }) {
        return tileUrl(src, coords.z, coords.x, coords.y);
      },
    });
    s.tiles = new (Layer as unknown as new (u: string, o: Leaflet.TileLayerOptions) => Leaflet.TileLayer)('', {
      maxNativeZoom: src.maxNativeZoom,
      maxZoom: 22,
      attribution: esc(src.attribution),
      // OpenStreetMap liefert ohne Referer nur Sperrkacheln; übertragen wird nur die Domain.
      referrerPolicy: src.id === 'osm' ? 'strict-origin' : 'no-referrer',
    }) as Leaflet.Layer;
    s.tiles.addTo(map);
    (s.tiles as Leaflet.TileLayer).bringToBack();
  }

  function renderData() {
    const s = state.current;
    if (!s) return;
    const { L, map, data } = s;
    const p = propsRef.current;
    const interactive = (p.mode ?? 'view') === 'view';
    data.clearLayers();
    for (const m of p.meadows) {
      if (m.polygon.length < 3) continue;
      const poly = L.polygon(
        m.polygon.map((q) => [q.lat, q.lng] as [number, number]),
        { color: m.color, weight: 4, fillOpacity: 0.12, opacity: 0.95, interactive: interactive && !!p.onMeadowClick },
      );
      poly.on('click', (e) => {
        if ((propsRef.current.mode ?? 'view') !== 'view') return;
        L.DomEvent.stop(e);
        propsRef.current.onMeadowClick?.(m.id);
      });
      if (map.getZoom() >= 15) poly.bindTooltip(esc(m.name), { permanent: true, direction: 'center', className: 'meadow-label', pane: 'meadowLabels', opacity: 0.9 });
      poly.addTo(data);
    }
    for (const mk of p.markers ?? []) {
      const circle = L.circleMarker([mk.lat, mk.lng], { radius: 14, color: '#16130F', weight: 3, fillColor: '#F2C14E', fillOpacity: 0.9 }).bindTooltip(esc(mk.title)).addTo(data);
      const { href } = mk;
      if (href) circle.on('click', () => window.location.assign(href));
    }
    const b = map.getBounds();
    const nodes = clusterTrees(p.trees, {
      zoom: map.getZoom(),
      bounds: { north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() },
    });
    for (const node of nodes) {
      if (node.kind === 'cluster') {
        const outer = node.count >= 100 ? 48 : node.count >= 10 ? 42 : 38;
        const ring = (node.worstStatus && STATUS_MARKER_COLORS[node.worstStatus]) || '#2F5D1E';
        const html = `<div class="map-cluster" style="width:${outer}px;height:${outer}px;border-color:${ring}">${node.count}</div>`;
        const icon = L.divIcon({ className: 'map-tree-hit', html, iconSize: [52, 52], iconAnchor: [26, 26] });
        const cm = L.marker([node.lat, node.lng], { icon, keyboard: false, interactive, zIndexOffset: 500, title: `${node.count} Bäume` });
        cm.on('click', () => {
          const cb = node.bounds;
          if (Math.abs(cb.north - cb.south) < 1e-6 && Math.abs(cb.east - cb.west) < 1e-6) {
            map.setView([node.lat, node.lng], Math.min(20, map.getZoom() + 2.5));
          } else {
            map.fitBounds([[cb.south, cb.west], [cb.north, cb.east]], { padding: [48, 48], maxZoom: 19 });
          }
        });
        cm.addTo(data);
        continue;
      }
      const t = node.tree;
      const size = t.selected ? 40 : 32;
      const fill = (t.status && STATUS_MARKER_COLORS[t.status]) || '#FFFFFF';
      const textCol = t.status === 'gesichert' ? '#FFFFFF' : '#16130F';
      const html = `<div class="map-tree${t.status ? '' : ' nostatus'}${t.pick ? ' pick' : ''}" style="position:relative;width:${size}px;height:${size}px;background:${fill};color:${textCol};border-color:${t.selected ? '#B3261E' : '#16130F'}">${esc((t.label ?? '').slice(0, 4))}</div>`;
      const icon = L.divIcon({ className: 'map-tree-hit', html, iconSize: [48, 48], iconAnchor: [24, 24] });
      const marker = L.marker([t.lat, t.lng], { icon, keyboard: false, interactive, zIndexOffset: t.selected ? 1000 : 0, title: t.title ?? t.label ?? '' });
      marker.on('click', () => {
        if (t.href) window.location.assign(t.href);
        else propsRef.current.onTreeClick?.(t.id);
      });
      marker.addTo(data);
    }
  }

  function renderDraft(emit: boolean) {
    const s = state.current;
    if (!s) return;
    const { L, draw } = s;
    draw.clearLayers();
    if (propsRef.current.mode !== 'draw') return;
    const pts = draft.current.map((q) => [q.lat, q.lng] as [number, number]);
    if (pts.length >= 3) L.polygon(pts, { color: '#B3261E', weight: 4, dashArray: '8 6', fillOpacity: 0.15, interactive: false }).addTo(draw);
    else if (pts.length === 2) L.polyline(pts, { color: '#B3261E', weight: 4, dashArray: '8 6', interactive: false }).addTo(draw);
    draft.current.forEach((q, i) => {
      const icon = L.divIcon({ className: '', html: `<div class="map-vertex${i === 0 ? ' first' : ''}"></div>`, iconSize: [26, 26], iconAnchor: [13, 13] });
      const mk = L.marker([q.lat, q.lng], { icon, draggable: true, keyboard: false });
      mk.on('drag', (e) => {
        const ll = (e.target as Leaflet.Marker).getLatLng();
        draft.current = draft.current.map((d, j) => (j === i ? { lat: ll.lat, lng: ll.lng } : d));
      });
      mk.on('dragend', () => renderDraft(true));
      // Rechtsklick entfernt eine Ecke
      mk.on('contextmenu', () => {
        draft.current = draft.current.filter((_, j) => j !== i);
        renderDraft(true);
      });
      mk.addTo(draw);
    });
    if (emit) propsRef.current.onDraw?.(draft.current);
  }

  function fit() {
    const s = state.current;
    if (!s) return;
    const p = propsRef.current;
    const key = p.fitKey ?? 'default';
    if (s.fitted === key) return;
    const pts: [number, number][] = [
      ...p.meadows.flatMap((m) => m.polygon.map((q) => [q.lat, q.lng] as [number, number])),
      ...p.trees.map((t) => [t.lat, t.lng] as [number, number]),
      ...(p.markers ?? []).map((m) => [m.lat, m.lng] as [number, number]),
    ];
    if (pts.length === 1) s.map.setView(pts[0], 18);
    else if (pts.length > 1) s.map.fitBounds(pts, { padding: [40, 40], maxZoom: 19 });
    s.fitted = key;
  }

  // Auf Prop-Änderungen reagieren
  const treesKey = JSON.stringify(props.trees);
  const meadowsKey = JSON.stringify(props.meadows);
  const markersKey = JSON.stringify(props.markers ?? []);
  useEffect(() => {
    renderData();
    fit();
     
  }, [treesKey, meadowsKey, markersKey, props.mode, props.fitKey]);

  useEffect(() => {
    renderTiles();
     
  }, [props.tileSource, props.customTileUrl]);

  const drawStartKey = JSON.stringify(props.drawStart ?? []);
  useEffect(() => {
    draft.current = props.mode === 'draw' ? [...(props.drawStart ?? [])] : [];
    // Zurücksetzen im Zeichenmodus melden, damit der Entwurf der Seite übereinstimmt
    renderDraft(props.mode === 'draw');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.mode, drawStartKey, props.drawRevision]);

  return <div ref={el} className={`map ${props.className ?? ''}`} style={{ cursor: props.mode && props.mode !== 'view' ? 'crosshair' : undefined }} />;
}
