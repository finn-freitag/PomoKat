import { STATUS_MARKER_COLORS, STATUS_RANK } from '@pomokat/shared';

import { colors } from '@/theme';
import { LEAFLET_CSS, LEAFLET_JS } from './leafletAssets';

/**
 * Vollständig eingebettete Leaflet-Karte (läuft offline in WebView bzw. iframe).
 * Kommunikation ausschließlich über JSON-Nachrichten:
 *   Host → Karte: window.__recv(msg)
 *   Karte → Host: ReactNativeWebView.postMessage / parent.postMessage
 * Kacheln werden beim Host angefragt (tileReq), der sie aus dem Offline-Cache
 * liefert oder nachlädt.
 *
 * Enthält räumliches O(N)-Marker-Clustering + Viewport-Culling für große
 * Bestände (500+ Bäume) sowie einen Kompass-Blickkegel an der GPS-Position.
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
  var STATUS_RANK = ${JSON.stringify(STATUS_RANK)};
  var CELL_PX = 52;
  var UNCLUSTER_ZOOM = 18.5;

  function statusRank(s) {
    if (!s) return 0;
    var i = STATUS_RANK.indexOf(s);
    return i >= 0 ? i : 0;
  }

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

  function clusterIcon(count, worstStatus) {
    var outer = count >= 100 ? 54 : count >= 10 ? 48 : 42;
    var ring = (worstStatus && STATUS_COL[worstStatus]) || C.primary;
    var text = count >= 1000 ? Math.round(count / 100) / 10 + 'k' : String(count);
    var html = '<div class="cluster" style="width:' + outer + 'px;height:' + outer + 'px;border-color:' + ring + '">' +
      '<span class="cluster-num">' + escapeHtml(text) + '</span></div>';
    return L.divIcon({ className: 'tree-hit', html: html, iconSize: [60, 60], iconAnchor: [30, 30] });
  }

  function projectPx(lat, lng, worldSize) {
    var clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
    var sin = Math.sin((clamped * Math.PI) / 180);
    return {
      x: ((lng + 180) / 360) * worldSize,
      y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize
    };
  }

  function rootBucket(b) {
    while (b.mergedInto) b = b.mergedInto;
    return b;
  }

  function mergeBucket(target, src) {
    target.sumX += src.sumX;
    target.sumY += src.sumY;
    target.sumLat += src.sumLat;
    target.sumLng += src.sumLng;
    if (src.north > target.north) target.north = src.north;
    if (src.south < target.south) target.south = src.south;
    if (src.east > target.east) target.east = src.east;
    if (src.west < target.west) target.west = src.west;
    if (src.minRank < target.minRank) target.minRank = src.minRank;
    target.hasAnyStatus = target.hasAnyStatus || src.hasAnyStatus;
    for (var i = 0; i < src.trees.length; i++) target.trees.push(src.trees[i]);
    src.mergedInto = target;
  }

  function renderMeadows() {
    meadowLayer.clearLayers();
    lastData.meadows.forEach(function (m) {
      if (!m.polygon || m.polygon.length < 3) return;
      var poly = L.polygon(m.polygon.map(function (p) { return [p.lat, p.lng]; }), {
        color: m.color, weight: 4, fillOpacity: 0.12, opacity: 0.95, interactive: mode === 'view'
      });
      poly.on('click', function (e) { if (mode === 'view') { L.DomEvent.stop(e); send({ type: 'meadowTap', id: m.id }); } });
      if (mode === 'view' && map.getZoom() >= 15) poly.bindTooltip(escapeHtml(m.name), { permanent: true, direction: 'center', className: 'meadow-label', pane: 'meadowLabels', opacity: 0.85 });
      poly.addTo(meadowLayer);
    });
  }

  function addTreeMarker(t) {
    var mk = L.marker([t.lat, t.lng], { icon: treeIcon(t), keyboard: false, interactive: mode === 'view', zIndexOffset: t.selected ? 1000 : 0 });
    mk.on('click', function () { if (mode === 'view') send({ type: 'treeTap', id: t.id }); });
    mk.addTo(treeLayer);
  }

  function renderTrees() {
    treeLayer.clearLayers();
    var list = lastData.trees || [];
    if (!list.length) return;

    var b = map.getBounds();
    var dLat = Math.max(0.0002, (b.getNorth() - b.getSouth()) * 0.25);
    var dLng = Math.max(0.0002, (b.getEast() - b.getWest()) * 0.25);
    var pN = b.getNorth() + dLat, pS = b.getSouth() - dLat, pE = b.getEast() + dLng, pW = b.getWest() - dLng;
    var zoom = map.getZoom();

    var visible = [];
    var pinned = [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (t.lat == null || t.lng == null) continue;
      if (t.selected) { pinned.push(t); continue; }
      if (t.lat > pN || t.lat < pS || t.lng > pE || t.lng < pW) continue;
      visible.push(t);
    }

    if (zoom >= UNCLUSTER_ZOOM) {
      for (var j = 0; j < visible.length; j++) addTreeMarker(visible[j]);
      for (var p = 0; p < pinned.length; p++) addTreeMarker(pinned[p]);
      return;
    }

    var worldSize = 256 * Math.pow(2, zoom);
    var grid = Object.create(null);
    var buckets = [];

    for (var k = 0; k < visible.length; k++) {
      var item = visible[k];
      var pt = projectPx(item.lat, item.lng, worldSize);
      var gx = Math.floor(pt.x / CELL_PX);
      var gy = Math.floor(pt.y / CELL_PX);
      var key = gx + ':' + gy;
      var rk = item.status ? statusRank(item.status) : 0;
      var cur = grid[key];
      if (cur) {
        cur.sumX += pt.x; cur.sumY += pt.y;
        cur.sumLat += item.lat; cur.sumLng += item.lng;
        if (item.lat > cur.north) cur.north = item.lat;
        if (item.lat < cur.south) cur.south = item.lat;
        if (item.lng > cur.east) cur.east = item.lng;
        if (item.lng < cur.west) cur.west = item.lng;
        if (rk < cur.minRank) cur.minRank = rk;
        if (item.status) cur.hasAnyStatus = true;
        cur.trees.push(item);
      } else {
        var nb = {
          gx: gx, gy: gy, sumX: pt.x, sumY: pt.y, sumLat: item.lat, sumLng: item.lng,
          north: item.lat, south: item.lat, east: item.lng, west: item.lng,
          minRank: rk, hasAnyStatus: !!item.status, trees: [item], mergedInto: null
        };
        grid[key] = nb;
        buckets.push(nb);
      }
    }

    var mergeDistSq = Math.pow(CELL_PX * 0.78, 2);
    var offsets = [[1, 0], [-1, 1], [0, 1], [1, 1]];
    for (var m = 0; m < buckets.length; m++) {
      var bk = buckets[m];
      for (var oi = 0; oi < offsets.length; oi++) {
        var other = grid[(bk.gx + offsets[oi][0]) + ':' + (bk.gy + offsets[oi][1])];
        if (!other) continue;
        var ra = rootBucket(bk), rc = rootBucket(other);
        if (ra === rc) continue;
        var dx = ra.sumX / ra.trees.length - rc.sumX / rc.trees.length;
        var dy = ra.sumY / ra.trees.length - rc.sumY / rc.trees.length;
        if (dx * dx + dy * dy <= mergeDistSq) {
          if (ra.trees.length >= rc.trees.length) mergeBucket(ra, rc);
          else mergeBucket(rc, ra);
        }
      }
    }

    for (var bi = 0; bi < buckets.length; bi++) {
      var cell = buckets[bi];
      if (cell.mergedInto) continue;
      var cnt = cell.trees.length;
      if (cnt === 1) {
        addTreeMarker(cell.trees[0]);
      } else {
        (function (c, n) {
          var lat = c.sumLat / n, lng = c.sumLng / n;
          var worst = c.hasAnyStatus ? (STATUS_RANK[c.minRank] || 'unbestimmt') : 'unbestimmt';
          var cm = L.marker([lat, lng], {
            icon: clusterIcon(n, worst),
            keyboard: false,
            interactive: mode === 'view',
            zIndexOffset: 500
          });
          cm.on('click', function (e) {
            if (mode !== 'view') return;
            L.DomEvent.stop(e);
            if (Math.abs(c.north - c.south) < 1e-6 && Math.abs(c.east - c.west) < 1e-6) {
              map.flyTo([lat, lng], Math.min(20, map.getZoom() + 2.5), { duration: 0.45 });
            } else {
              map.fitBounds([[c.south, c.west], [c.north, c.east]], { padding: [52, 52], maxZoom: 19 });
            }
          });
          cm.addTo(treeLayer);
        })(cell, cnt);
      }
    }

    for (var pi = 0; pi < pinned.length; pi++) addTreeMarker(pinned[pi]);
  }

  function renderData() {
    renderMeadows();
    renderTrees();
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

  // ── Eigene Position + Kompass-Blickrichtung ──
  var currentUser = null;
  var currentHeading = null;

  function coneStyle(deg) {
    if (deg == null || !isFinite(deg)) return 'display:none';
    return 'display:block;transform:rotate(' + Number(deg).toFixed(1) + 'deg)';
  }

  function renderUser(u) {
    currentUser = u || null;
    userLayer.clearLayers();
    if (!u) return;
    L.circle([u.lat, u.lng], { radius: u.accuracy || 5, color: '#1C6FD1', weight: 2, fillOpacity: 0.12, interactive: false }).addTo(userLayer);
    var html =
      '<div class="user-wrap">' +
        '<div id="user-cone" class="user-cone" style="' + coneStyle(currentHeading) + '">' +
          '<svg width="96" height="96" viewBox="0 0 96 96">' +
            '<defs><radialGradient id="coneGrad" cx="50%" cy="50%" r="50%">' +
              '<stop offset="15%" stop-color="#1C6FD1" stop-opacity="0.55" />' +
              '<stop offset="100%" stop-color="#1C6FD1" stop-opacity="0.0" />' +
            '</radialGradient></defs>' +
            '<path d="M48 48 L22 8 A46 46 0 0 1 74 8 Z" fill="url(#coneGrad)" />' +
            '<polygon points="48,9 41,23 48,19 55,23" fill="#1C6FD1" stroke="#FFFFFF" stroke-width="1.5" />' +
          '</svg>' +
        '</div>' +
        '<div class="user-dot"></div>' +
      '</div>';
    var icon = L.divIcon({ className: 'user-hit', html: html, iconSize: [96, 96], iconAnchor: [48, 48] });
    L.marker([u.lat, u.lng], { icon: icon, interactive: false, keyboard: false, zIndexOffset: 900 }).addTo(userLayer);
  }

  function setHeading(deg) {
    currentHeading = (deg != null && isFinite(deg)) ? Number(deg) : null;
    var el = document.getElementById('user-cone');
    if (el) {
      if (currentHeading == null) {
        el.style.display = 'none';
      } else {
        el.style.display = 'block';
        el.style.transform = 'rotate(' + currentHeading.toFixed(1) + 'deg)';
      }
    } else if (currentUser) {
      renderUser(currentUser);
    }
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
    if ((zoomWas >= 15) !== (z >= 15)) renderMeadows();
    renderTrees();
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
      case 'heading': setHeading(msg.heading); break;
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
  font-weight: 800; font-size: 14px; box-shadow: 0 2px 6px rgba(0,0,0,.6); position: relative; }
.tree.nostatus { border-style: dashed; }
.tree .pick { position: absolute; right: -5px; top: -5px; width: 13px; height: 13px; border-radius: 50%; background: ${colors.accent}; border: 2px solid #fff; }
.cluster { box-sizing: border-box; border-radius: 50%; background: #16130F; border: 4px solid ${colors.primary};
  box-shadow: 0 0 0 2px #fff, 0 3px 8px rgba(0,0,0,.65); display: flex; align-items: center; justify-content: center; }
.cluster-num { color: #FFFFFF; font-weight: 900; font-size: 15px; letter-spacing: 0.2px; }
.user-hit { background: transparent; border: none; pointer-events: none; }
.user-wrap { position: relative; width: 96px; height: 96px; display: flex; align-items: center; justify-content: center; pointer-events: none; }
.user-cone { position: absolute; left: 0; top: 0; width: 96px; height: 96px; transform-origin: 48px 48px; pointer-events: none; }
.user-dot { width: 18px; height: 18px; border-radius: 50%; background: #1C6FD1; border: 3px solid #FFFFFF; box-sizing: border-box; box-shadow: 0 1px 5px rgba(0,0,0,.55); position: relative; z-index: 2; }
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
