import { STATUS_MARKER_COLORS } from '@pomokat/shared';

import { colors } from '@/theme';
import { LEAFLET_CSS, LEAFLET_JS } from './leafletAssets';

/**
 * Vollständig eingebettete Leaflet-Karte (läuft offline in WebView bzw. iframe).
 * Kommunikation ausschließlich über JSON-Nachrichten:
 *   Host → Karte: window.__recv(msg)
 *   Karte → Host: ReactNativeWebView.postMessage / parent.postMessage
 * Kacheln werden beim Host angefragt (tileReq), der sie aus dem Offline-Cache
 * liefert oder nachlädt.
 */
const MAP_SCRIPT = String.raw`
(function () {
  var C = window.__COLORS;
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage({ __pomokat: true, payload: s }, '*');
  }

  var map = L.map('map', { zoomControl: false, attributionControl: true, maxZoom: 22, tapHold: true, zoomSnap: 0.5 })
    .setView([51.1657, 10.4515], 6);
  map.attributionControl.setPrefix('');

  // ── Kachel-Layer mit Host-Bridge ──
  var seq = 0, pending = {};
  var BridgeLayer = L.GridLayer.extend({
    createTile: function (coords, done) {
      var img = document.createElement('img');
      img.alt = '';
      img.setAttribute('role', 'presentation');
      var id = ++seq;
      pending[id] = { img: img, done: done };
      send({ type: 'tileReq', id: id, z: coords.z, x: coords.x, y: coords.y });
      return img;
    }
  });
  var tileLayer = null;
  function setTiles(t) {
    if (tileLayer) map.removeLayer(tileLayer);
    pending = {};
    tileLayer = new BridgeLayer({ maxNativeZoom: t.maxNativeZoom, maxZoom: 22, attribution: t.attribution, keepBuffer: 3 });
    tileLayer.addTo(map);
    tileLayer.bringToBack();
  }
  function onTile(id, src) {
    var p = pending[id];
    if (!p) return;
    delete pending[id];
    if (!src) { p.done(new Error('offline'), p.img); return; }
    p.img.onload = function () { p.done(null, p.img); };
    p.img.onerror = function () { p.done(new Error('load'), p.img); };
    p.img.src = src;
  }

  // ── Daten-Layer ──
  // Offline-Gebiete unterhalb der Wiesen und Bäume, rein visuell (nicht klickbar)
  map.createPane('offlineRegions').style.zIndex = 350;
  map.getPane('offlineRegions').style.pointerEvents = 'none';
  // Wiesen-Beschriftungen unterhalb der Baum-Marker, damit nichts verdeckt wird
  map.createPane('meadowLabels').style.zIndex = 450;
  map.getPane('meadowLabels').style.pointerEvents = 'none';
  var offlineLayer = L.layerGroup().addTo(map);
  var meadowLayer = L.layerGroup().addTo(map);
  var treeLayer = L.layerGroup().addTo(map);
  var userLayer = L.layerGroup().addTo(map);
  var drawLayer = L.layerGroup().addTo(map);
  var lastData = { meadows: [], trees: [] };
  var mode = 'view';

  var STATUS_COL = ${JSON.stringify(STATUS_MARKER_COLORS)};

  function treeIcon(t) {
    var sel = !!t.selected;
    var size = sel ? 44 : 34;
    var fill = (t.status && STATUS_COL[t.status]) || '#FFFFFF';
    var textCol = t.status === 'gesichert' ? '#FFFFFF' : '#16130F';
    var ring = sel ? C.accent : '#16130F';
    var label = escapeHtml((t.label || '').toString().slice(0, 4));
    var html = '<div class="tree' + (t.status ? '' : ' nostatus') + '" style="width:' + size + 'px;height:' + size + 'px;background:' + fill +
      ';border-color:' + ring + ';color:' + textCol + ';border-width:' + (sel ? 4 : 3) + 'px">' + label + (t.pick ? '<i class="pick"></i>' : '') + '</div>';
    // Großzügige unsichtbare Trefferfläche für Handschuhe
    return L.divIcon({ className: 'tree-hit', html: html, iconSize: [56, 56], iconAnchor: [28, 28] });
  }

  function renderData() {
    meadowLayer.clearLayers();
    treeLayer.clearLayers();
    lastData.meadows.forEach(function (m) {
      if (!m.polygon || m.polygon.length < 3) return;
      var poly = L.polygon(m.polygon.map(function (p) { return [p.lat, p.lng]; }), {
        color: m.color, weight: 4, fillOpacity: 0.12, opacity: 0.95, interactive: mode === 'view'
      });
      poly.on('click', function (e) { if (mode === 'view') { L.DomEvent.stop(e); send({ type: 'meadowTap', id: m.id }); } });
      if (mode === 'view' && map.getZoom() >= 15) poly.bindTooltip(escapeHtml(m.name), { permanent: true, direction: 'center', className: 'meadow-label', pane: 'meadowLabels', opacity: 0.85 });
      poly.addTo(meadowLayer);
    });
    lastData.trees.forEach(function (t) {
      if (t.lat == null) return;
      var mk = L.marker([t.lat, t.lng], { icon: treeIcon(t), keyboard: false, interactive: mode === 'view', zIndexOffset: t.selected ? 1000 : 0 });
      mk.on('click', function (e) { if (mode === 'view') send({ type: 'treeTap', id: t.id }); });
      mk.addTo(treeLayer);
    });
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ── Polygon-Zeichnen ──
  var draft = [];
  function vertexIcon(i) {
    return L.divIcon({ className: 'vertex-hit', html: '<div class="vertex' + (i === 0 ? ' first' : '') + '"></div>', iconSize: [48, 48], iconAnchor: [24, 24] });
  }
  function renderDraft(emit) {
    drawLayer.clearLayers();
    if (mode !== 'draw') return;
    var latlngs = draft.map(function (p) { return [p.lat, p.lng]; });
    if (latlngs.length >= 3) L.polygon(latlngs, { color: C.accent, weight: 4, dashArray: '8 6', fillOpacity: 0.15, interactive: false }).addTo(drawLayer);
    else if (latlngs.length === 2) L.polyline(latlngs, { color: C.accent, weight: 4, dashArray: '8 6', interactive: false }).addTo(drawLayer);
    draft.forEach(function (p, i) {
      var mk = L.marker([p.lat, p.lng], { icon: vertexIcon(i), draggable: true, keyboard: false });
      mk.on('drag', function (e) { var ll = e.target.getLatLng(); draft[i] = { lat: ll.lat, lng: ll.lng }; });
      mk.on('dragend', function () { renderDraft(true); });
      mk.addTo(drawLayer);
    });
    if (emit) send({ type: 'draw', points: draft });
  }

  // ── Offline-Gebiete ──
  function renderOfflineRegions(regions) {
    offlineLayer.clearLayers();
    (regions || []).forEach(function (r) {
      if (!r || !r.bounds) return;
      var b = r.bounds;
      var stroke = r.complete ? '#2E7D32' : '#C77700';
      var fill = r.complete ? '#4CAF50' : '#F59E0B';
      L.rectangle([[b.south, b.west], [b.north, b.east]], {
        pane: 'offlineRegions',
        color: stroke,
        weight: 2.5,
        dashArray: '8 6',
        fillColor: fill,
        fillOpacity: 0.12,
        opacity: 0.9,
        interactive: false
      }).addTo(offlineLayer);
      if (r.name) {
        var shortName = escapeHtml(String(r.name).slice(0, 24));
        var badge = L.divIcon({
          className: 'offline-badge-wrap',
          html: '<div class="offline-badge' + (r.complete ? '' : ' incomplete') + '">' + shortName + '</div>',
          iconSize: [0, 0],
          iconAnchor: [-6, -6]
        });
        L.marker([b.north, b.west], { pane: 'offlineRegions', icon: badge, interactive: false, keyboard: false }).addTo(offlineLayer);
      }
    });
  }

  // ── Eigene Position ──
  function renderUser(u) {
    userLayer.clearLayers();
    if (!u) return;
    L.circle([u.lat, u.lng], { radius: u.accuracy || 5, color: '#1C6FD1', weight: 2, fillOpacity: 0.12, interactive: false }).addTo(userLayer);
    L.circleMarker([u.lat, u.lng], { radius: 9, color: '#FFFFFF', weight: 3, fillColor: '#1C6FD1', fillOpacity: 1, interactive: false }).addTo(userLayer);
  }

  function setMode(m, points) {
    mode = m;
    document.body.className = 'mode-' + m;
    if (m === 'draw') draft = (points || []).slice();
    else draft = [];
    renderDraft(false);
    renderData();
  }

  function emitView() {
    var c = map.getCenter(), b = map.getBounds();
    send({ type: 'view', lat: c.lat, lng: c.lng, zoom: map.getZoom(),
      bounds: { north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() } });
  }

  map.on('click', function (e) {
    if (mode === 'draw') { draft.push({ lat: e.latlng.lat, lng: e.latlng.lng }); renderDraft(true); }
  });
  map.on('contextmenu', function (e) {
    if (mode === 'view') send({ type: 'longPress', lat: e.latlng.lat, lng: e.latlng.lng });
  });
  var zoomWas = map.getZoom();
  map.on('moveend', function () {
    emitView();
    var z = map.getZoom();
    if ((zoomWas >= 15) !== (z >= 15)) renderData();
    zoomWas = z;
  });

  window.__recv = function (msg) {
    if (typeof msg === 'string') msg = JSON.parse(msg);
    switch (msg.type) {
      case 'tiles': setTiles(msg.source); break;
      case 'tile': onTile(msg.id, msg.src); break;
      case 'view': map.setView([msg.lat, msg.lng], msg.zoom || map.getZoom(), { animate: false }); break;
      case 'flyTo': map.flyTo([msg.lat, msg.lng], msg.zoom || Math.max(map.getZoom(), 18), { duration: 0.6 }); break;
      case 'data': lastData = msg; renderData(); break;
      case 'offlineRegions': renderOfflineRegions(msg.regions); break;
      case 'fit': {
        var pts = msg.points.map(function (p) { return [p.lat, p.lng]; });
        var pad = typeof msg.padding === 'number' ? msg.padding : 40;
        if (pts.length === 1) map.setView(pts[0], 19);
        else if (pts.length > 1) map.fitBounds(pts, { padding: [pad, pad], maxZoom: 19 });
        break;
      }
      case 'mode': setMode(msg.mode, msg.points); break;
      case 'drawAddCenter': { var c = map.getCenter(); draft.push({ lat: c.lat, lng: c.lng }); renderDraft(true); break; }
      case 'drawUndo': draft.pop(); renderDraft(true); break;
      case 'user': renderUser(msg.user); break;
      case 'zoom': map.setZoom(map.getZoom() + msg.delta); break;
    }
  };

  window.addEventListener('message', function (e) {
    if (e.data && e.data.__pomokatHost) window.__recv(e.data.payload);
  });

  send({ type: 'ready' });
  emitView();
})();
`;

const CSS = `
html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #2a2a2a; }
body { -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; font-family: -apple-system, Roboto, sans-serif; }
.tree-hit { background: transparent; border: none; display: flex; align-items: center; justify-content: center; }
.tree { box-sizing: border-box; border-radius: 50%; border-style: solid; display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: 14px; box-shadow: 0 2px 6px rgba(0,0,0,.6); }
.tree.nostatus { border-style: dashed; }
.tree { position: relative; }
.tree .pick { position: absolute; right: -5px; top: -5px; width: 13px; height: 13px; border-radius: 50%; background: ${colors.accent}; border: 2px solid #fff; }
.vertex-hit { background: transparent; border: none; }
.vertex { width: 22px; height: 22px; margin: 13px; border-radius: 50%; background: #fff; border: 4px solid ${colors.accent}; box-sizing: border-box; box-shadow: 0 1px 4px rgba(0,0,0,.6); }
.vertex.first { background: ${colors.accent}; }
.meadow-label { background: rgba(255,255,255,.88); border: none; box-shadow: none; font-weight: 700; font-size: 14px; color: #16130F; padding: 2px 8px; border-radius: 8px; }
.meadow-label:before { display: none; }
.offline-badge-wrap { background: transparent; border: none; pointer-events: none; }
.offline-badge { display: inline-block; white-space: nowrap; background: rgba(31,63,19,.86); color: #fff; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; border: 1px solid rgba(255,255,255,.45); box-shadow: 0 1px 3px rgba(0,0,0,.35); }
.offline-badge.incomplete { background: rgba(138,90,0,.9); }
.leaflet-control-attribution { font-size: 10px; background: rgba(255,255,255,.75) !important; }
.crosshair { display: none; position: absolute; left: 50%; top: 50%; width: 64px; height: 64px; margin: -32px 0 0 -32px; z-index: 900; pointer-events: none; }
.crosshair:before, .crosshair:after { content: ''; position: absolute; background: #fff; box-shadow: 0 0 0 2px ${colors.accent}; }
.crosshair:before { left: 31px; top: 0; width: 2px; height: 64px; }
.crosshair:after { top: 31px; left: 0; height: 2px; width: 64px; }
.crosshair i { position: absolute; left: 22px; top: 22px; width: 20px; height: 20px; border-radius: 50%; border: 3px solid ${colors.accent}; box-sizing: border-box; }
body.mode-place .crosshair, body.mode-draw .crosshair { display: block; }
`;

export function buildMapHtml(): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>${LEAFLET_CSS}</style><style>${CSS}</style></head>
<body class="mode-view"><div id="map"></div><div class="crosshair"><i></i></div>
<script>window.__COLORS = ${JSON.stringify({ primary: colors.primary, accent: colors.accent })};</script>
<script>${LEAFLET_JS}</script>
<script>${MAP_SCRIPT}</script>
</body></html>`;
}
