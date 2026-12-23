import { describe, expect, it } from 'vitest';

import { buildBackupZip, isZipBytes, parseBackupJson, parseBackupZip } from '../src/backup';
import { clusterTrees } from '../src/clustering';
import { buildCSV, buildGeoJSON, buildGPX, buildGraftCSV, buildKML, type ExportGraft, type ExportMeadow, type ExportTree } from '../src/export';
import { cardinalDirection, distance, formatDistance, formatHeading, smoothHeading } from '../src/geo';
import {
  detectImportFormat,
  parseCsvImport,
  parseGeoJsonImport,
  parseGpxImport,
  parseImportDataset,
  parseKmlImport,
  utmToLatLng,
} from '../src/importData';
import { parseQrPayload } from '../src/qr';
import { compareTreeLabels, sortTrees } from '../src/sorting';
import { builtinVarietyId } from '../src/varieties';
import {
  buildCustomWmsUrl,
  isValidTileTemplate,
  parseCustomWmsUrl,
  resolveTileSource,
  splitCustomWmsInput,
  STATE_DOP_SOURCES,
  tileUrl,
} from '../src/tileSources';

describe('Amtliche Bundesländer-DOPs & eigene WMS-Quellen', () => {
  it('enthält alle 9 Bundesländer-DOPs (BW, BY, BB, HE, NI, NRW, RLP, SN, TH) mit erlaubtem Bulk-Download', () => {
    const ids = STATE_DOP_SOURCES.map((s) => s.id);
    expect(ids).toEqual(
      expect.arrayContaining(['bw_dop', 'by_dop', 'bb_dop', 'he_dop', 'ni_dop', 'nrw_dop', 'rlp_dop', 'sn_dop', 'th_dop']),
    );
    for (const src of STATE_DOP_SOURCES) {
      expect(src.kind).toBe('wms');
      expect(src.allowBulkDownload).toBe(true);
      expect(src.url.startsWith('https://')).toBe(true);
      expect(src.layers?.length).toBeGreaterThan(0);
      expect(src.shortName?.length).toBeGreaterThan(0);
      const u = tileUrl(src, 17, 68800, 44100);
      expect(u).toContain('SERVICE=WMS');
      expect(u).toContain('CRS=EPSG:3857');
      expect(u).toContain(`LAYERS=${encodeURIComponent(src.layers!)}`);
    }
  });

  it('unterstützt eigene WMS-Quellen (LAYERS-URL, GetMap-URL, {bbox}-Template, PNG & WMS 1.1.1)', () => {
    const canonical = buildCustomWmsUrl('https://wms.example.org/ows?map=obst.map&SERVICE=WMS&REQUEST=GetCapabilities', 'dop20_rgb', 'image/png');
    expect(canonical).toBe('https://wms.example.org/ows?map=obst.map&LAYERS=dop20_rgb&FORMAT=image%2Fpng'.replace('%2F', '/'));
    expect(isValidTileTemplate(canonical)).toBe(true);

    const parsed = parseCustomWmsUrl('https://wms.example.org/ows?map=obst.map&SERVICE=WMS&VERSION=1.1.1&LAYERS=dop20_rgb&FORMAT=image/png');
    expect(parsed).toEqual({
      baseUrl: 'https://wms.example.org/ows?map=obst.map',
      layers: 'dop20_rgb',
      format: 'image/png',
      version: '1.1.1',
    });

    const src = resolveTileSource('custom', 'https://wms.example.org/ows?map=obst.map&VERSION=1.1.1&LAYERS=dop20_rgb&FORMAT=image/png');
    expect(src.kind).toBe('wms');
    expect(src.allowBulkDownload).toBe(true);
    const tile = tileUrl(src, 16, 34000, 22000);
    expect(tile).toContain('map=obst.map&SERVICE=WMS&VERSION=1.1.1');
    expect(tile).toContain('SRS=EPSG:3857');
    expect(tile).toContain('TRANSPARENT=TRUE');

    const bboxSrc = resolveTileSource('custom', 'https://wms.example.org/service?LAYERS=luftbild&BBOX={bbox-epsg-3857}');
    expect(bboxSrc.kind).toBe('wms');
    expect(tileUrl(bboxSrc, 15, 17000, 11000)).not.toContain('{bbox-epsg-3857}');

    const split = splitCustomWmsInput('https://wms.example.org/ows?SERVICE=WMS&REQUEST=GetMap&LAYERS=ortho_20');
    expect(split).toEqual({ baseUrl: 'https://wms.example.org/ows', layers: 'ortho_20', format: 'image/jpeg' });

    expect(isValidTileTemplate('http://wms.example.org/ows?LAYERS=dop')).toBe(false);
    expect(isValidTileTemplate('https://wms.example.org/ows')).toBe(false);
  });
});

describe('Backup-Import (JSON) & Komplett-Backup als ZIP inkl. Fotos', () => {
  it('erzeugt und entpackt ein Komplett-Backup als ZIP inkl. Fotodateien und normalisiert v1/v2-Daten', () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 0xff, 0xd9]);
    const data = {
      meadows: [
        {
          id: '11111111-1111-1111-1111-111111111111',
          name: 'Südhang',
          polygon: [
            { lat: 50.1, lng: 8.9 },
            { lat: 50.101, lng: 8.901 },
            { lat: 50.1, lng: 8.902 },
          ],
          self_pick: true,
          created_at: '2026-01-01T10:00:00.000Z',
          updated_at: '2026-01-02T10:00:00.000Z',
          deleted_at: null,
        },
      ],
      varieties: [
        { id: builtinVarietyId(1), name: 'Ignorieren', is_custom: 0, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
        { id: '22222222-2222-2222-2222-222222222222', name: 'Lokaler Mostapfel', species: 'apfel', is_custom: 1, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
      ],
      trees: [
        {
          id: '33333333-3333-3333-3333-333333333333',
          short_id: '3tgsp',
          meadow_id: '11111111-1111-1111-1111-111111111111',
          label: '7',
          lat: 50.1003,
          lng: 8.901,
          species: 'apfel',
          planting_year_estimated: true,
          habitat: ['hoehlen'],
          created_at: '2026-01-01T10:00:00.000Z',
          updated_at: '2026-01-02T10:00:00.000Z',
          deleted_at: null,
        },
      ],
      photos: [
        {
          id: '44444444-4444-4444-4444-444444444444',
          tree_id: '33333333-3333-3333-3333-333333333333',
          kind: 'nachher',
          taken_at: '2026-02-15T12:00:00.000Z',
          created_at: '2026-02-15T12:00:00.000Z',
          updated_at: '2026-02-15T12:00:00.000Z',
          deleted_at: null,
        },
      ],
    };

    const zip = buildBackupZip(data, [{ id: '44444444-4444-4444-4444-444444444444', ext: '.jpg', bytes: fakeJpeg }], '2026-03-01T00:00:00.000Z');
    expect(isZipBytes(zip)).toBe(true);

    const unpacked = parseBackupZip(zip);
    expect(unpacked.backup.counts.meadows).toBe(1);
    expect(unpacked.backup.counts.trees).toBe(1);
    expect(unpacked.backup.counts.customVarieties).toBe(1); // builtin wurde gefiltert
    expect(unpacked.backup.counts.photos).toBe(1);
    expect(unpacked.backup.counts.embeddedPhotoFiles).toBe(1);
    expect(typeof unpacked.backup.tables.meadows[0].polygon).toBe('string');
    expect(unpacked.backup.tables.meadows[0].self_pick).toBe(1);
    expect(unpacked.backup.tables.trees[0].habitat).toBe('["hoehlen"]');

    const restoredPhoto = unpacked.photos.get('44444444-4444-4444-4444-444444444444');
    expect(restoredPhoto?.ext).toBe('.jpg');
    expect(Array.from(restoredPhoto?.bytes ?? [])).toEqual(Array.from(fakeJpeg));

    expect(() => parseBackupJson('{"hello":1}')).toThrow();
  });
});

describe('Bestandsdaten-Import (GeoJSON, CSV, KML, GPX & UTM32)', () => {
  const sampleMeadow: ExportMeadow = {
    id: 'm1',
    name: 'Talwiese',
    polygon: [
      { lat: 48.775, lng: 9.182 },
      { lat: 48.776, lng: 9.182 },
      { lat: 48.776, lng: 9.184 },
    ],
    tree_count: 2,
    notes: 'Südostlage',
    self_pick: 1,
  };
  const sampleTree: ExportTree = {
    id: 't1',
    short_id: '3tgsp',
    label: '12',
    meadow_name: 'Talwiese',
    varieties: 'Schöner aus Boskoop',
    worst_status: 'gesichert',
    planting_year: 1972,
    planting_year_estimated: 1,
    stem_form: 'hochstamm',
    crown_form: 'oeschberg_palmer',
    rootstock: 'Sämling',
    last_cut: '2025-02-10',
    lat: 48.7755,
    lng: 9.183,
    position_source: 'gps',
    gps_accuracy: 2.4,
    notes: 'Höhlenbaum',
    self_pick: true,
    species: 'apfel',
    tree_status: 'lebend',
    trunk_circumference_cm: 155,
    vitality: 1,
    care_state: 'gepflegt',
  };

  it('importiert GeoJSON (Flächen + Bäume) verlustfrei zurück', () => {
    const geoText = JSON.stringify(buildGeoJSON([sampleTree], [sampleMeadow]));
    expect(detectImportFormat('export.geojson', geoText)).toBe('geojson');
    const res = parseGeoJsonImport(geoText);
    expect(res.meadows).toHaveLength(1);
    expect(res.meadows[0].name).toBe('Talwiese');
    expect(res.meadows[0].polygon).toHaveLength(3);
    expect(res.trees).toHaveLength(1);
    expect(res.trees[0].shortId).toBe('3tgsp');
    expect(res.trees[0].label).toBe('12');
    expect(res.trees[0].plantingYear).toBe(1972);
    expect(res.trees[0].trunkCircumferenceCm).toBe(155);
    expect(res.trees[0].grafts[0]?.varietyName).toBe('Schöner aus Boskoop');
    expect(res.trees[0].grafts[0]?.status).toBe('gesichert');
  });

  it('importiert Baum-CSV, Sorten-CSV (Mehrsortenbaum) sowie QGIS/Excel-CSV mit BHD & WKT', () => {
    const csvText = buildCSV([sampleTree]);
    const res = parseCsvImport(csvText);
    expect(res.trees).toHaveLength(1);
    expect(res.trees[0].lat).toBeCloseTo(48.7755, 5);
    expect(res.trees[0].lng).toBeCloseTo(9.183, 5);
    expect(res.trees[0].plantingYearEstimated).toBe(true);

    // Sorten-CSV mit 2 Sorten am selben Baum wird zu 1 Baum mit 2 Grafts zusammengeführt
    const grafts: ExportGraft[] = [
      {
        tree_id: 't1', short_id: '3tgsp', label: '12', meadow_name: 'Talwiese', species: 'apfel', tree_status: 'lebend',
        lat: 48.7755, lng: 9.183, variety_name: 'Gravensteiner', working_name: null, is_main: 1,
        graft_year: null, crown_section: 'Hauptkrone', status: 'gesichert', determined_at: '2025-09-01', determined_by: 'Anna', determination_notes: null,
      },
      {
        tree_id: 't1', short_id: '3tgsp', label: '12', meadow_name: 'Talwiese', species: 'apfel', tree_status: 'lebend',
        lat: 48.7755, lng: 9.183, variety_name: 'Kaiser Wilhelm', working_name: null, is_main: 0,
        graft_year: 2020, crown_section: 'Südast', status: 'verdacht', determined_at: null, determined_by: null, determination_notes: null,
      },
    ];
    const graftRes = parseCsvImport(buildGraftCSV(grafts));
    expect(graftRes.trees).toHaveLength(1);
    expect(graftRes.trees[0].grafts).toHaveLength(2);

    // Externe QGIS/SEPP-CSV mit Komma-Trenner, WKT und BHD
    const qgisCsv = 'baum_nr,baumart,sorte,bhd_cm,wkt\n42,Birne,Gellerts Butterbirne,30,"POINT (9.183 48.7755)"';
    const qgisRes = parseImportDataset('qfield.csv', qgisCsv);
    expect(qgisRes.trees).toHaveLength(1);
    expect(qgisRes.trees[0].species).toBe('birne');
    expect(qgisRes.trees[0].trunkCircumferenceCm).toBe(Math.round(30 * Math.PI));
    expect(qgisRes.trees[0].lat).toBeCloseTo(48.7755, 5);
  });

  it('importiert KML und GPX korrekt', () => {
    const kmlRes = parseKmlImport(buildKML([sampleTree], [sampleMeadow]));
    expect(kmlRes.meadows).toHaveLength(1);
    expect(kmlRes.trees).toHaveLength(1);
    expect(kmlRes.trees[0].shortId).toBe('3tgsp');
    expect(kmlRes.trees[0].grafts[0]?.varietyName).toBe('Schöner aus Boskoop');

    const gpxRes = parseGpxImport(buildGPX([sampleTree]));
    expect(gpxRes.trees).toHaveLength(1);
    expect(gpxRes.trees[0].shortId).toBe('3tgsp');
    expect(gpxRes.trees[0].label).toBe('12');
    expect(gpxRes.trees[0].species).toBe('apfel');
  });

  it('konvertiert ETRS89 / UTM Zone 32N (EPSG:25832) präzise nach WGS84', () => {
    // Stuttgart Schlossplatz ca. E=513400, N=5402150 (Zone 32N) → ~48.7784° N, 9.1823° E
    const ll = utmToLatLng(513400, 5402150, 32);
    expect(ll).not.toBeNull();
    expect(ll!.lat).toBeCloseTo(48.7725, 2);
    expect(ll!.lng).toBeCloseTo(9.1824, 2);

    // Auch mit vorangestellter Zonenkennziffer 32…
    const withPrefix = utmToLatLng(32513400, 5402150);
    expect(withPrefix).toEqual(ll);
  });
});

describe('QR-Code-Scanner (Offline-Parser)', () => {
  it('erkennt Plaketten-URLs, App-Links, Aufdrucke und reine Kurz-IDs', () => {
    expect(parseQrPayload('https://pomokat.example.org/b/3tgsp')).toEqual({
      kind: 'tree_short_id',
      shortId: '3tgsp',
      url: 'https://pomokat.example.org/b/3tgsp',
    });
    expect(parseQrPayload('pomokat.example.org/b/3tgsp?ref=qr')).toEqual({
      kind: 'tree_short_id',
      shortId: '3tgsp',
      url: 'https://pomokat.example.org/b/3tgsp?ref=qr',
    });
    expect(parseQrPayload('https://pomokat.example.org/w/abcd2')).toEqual({
      kind: 'meadow_short_id',
      shortId: 'abcd2',
      url: 'https://pomokat.example.org/w/abcd2',
    });
    expect(parseQrPayload('ID 3tgsp')).toEqual({ kind: 'tree_short_id', shortId: '3tgsp' });
    expect(parseQrPayload('3TGSP')).toEqual({ kind: 'tree_short_id', shortId: '3tgsp' });
    expect(parseQrPayload('33333333-3333-3333-3333-333333333333')).toEqual({
      kind: 'tree_uuid',
      id: '33333333-3333-3333-3333-333333333333',
    });
    // Ungültige Zeichen (0/1/o/l sind im Alphabet ausgeschlossen)
    expect(parseQrPayload('01oli')).toBeNull();
    expect(parseQrPayload('https://example.org/impressum')).toBeNull();
  });
});

describe('Baumlisten-Sortierung & GPS-Entfernung', () => {
  const user = { lat: 50.0, lng: 8.0 };
  const trees = [
    { id: 'a', label: '10', meadow_name: 'B-Wiese', varieties: 'Gravensteiner', last_cut: '2025-02-01', lat: 50.002, lng: 8.0, updated_at: '2026-01-01' },
    { id: 'b', label: '2', meadow_name: 'B-Wiese', varieties: 'Boskoop', last_cut: null, lat: 50.0002, lng: 8.0, updated_at: '2026-03-01' },
    { id: 'c', label: '1', meadow_name: 'A-Wiese', varieties: 'Jakob Lebel', last_cut: '2022-01-15', lat: null, lng: null, updated_at: '2026-02-01' },
  ];

  it('sortiert nach GPS-Nähe, natürlicher Baumnummer und letztem Schnitt', () => {
    expect(compareTreeLabels('2', '10')).toBeLessThan(0);

    const nearby = sortTrees(trees, 'nearby', user);
    expect(nearby.map((x) => x.tree.id)).toEqual(['b', 'a', 'c']);
    expect(nearby[0].distanceM).toBeCloseTo(distance(user, { lat: 50.0002, lng: 8.0 }), 2);
    expect(nearby[2].distanceM).toBeNull();

    const byNum = sortTrees(trees, 'number', user);
    expect(byNum.map((x) => x.tree.id)).toEqual(['c', 'b', 'a']);

    const byCut = sortTrees(trees, 'lastCut', user);
    // Nie geschnitten ('b') zuerst, dann ältester Schnitt ('c'), dann neuester ('a')
    expect(byCut.map((x) => x.tree.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('Marker-Clustering (500+ Bäume) & Kompass-Blickrichtung', () => {
  it('gruppiert 1.000 Bäume performant und lässt ausgewählte Bäume einzeln stehen', () => {
    const trees = Array.from({ length: 1000 }, (_, i) => ({
      id: `t-${i}`,
      lat: 50.1 + (i % 40) * 0.00012,
      lng: 8.9 + Math.floor(i / 40) * 0.00012,
      status: (i % 5 === 0 ? 'unbestimmt' : 'gesichert') as 'unbestimmt' | 'gesichert',
      selected: i === 42,
    }));

    const clustered = clusterTrees(trees, {
      zoom: 14,
      bounds: { north: 50.12, south: 50.09, east: 8.92, west: 8.89 },
    });
    expect(clustered.length).toBeLessThan(50);
    expect(clustered.some((n) => n.kind === 'cluster' && n.count > 10)).toBe(true);
    // Ausgewählter Baum #42 bleibt trotz Zoom 14 einzeln sichtbar
    expect(clustered.some((n) => n.kind === 'tree' && n.tree.id === 't-42')).toBe(true);
    // Gesamtzahl aller repräsentierten Bäume entspricht 1.000
    const represented = clustered.reduce((sum, n) => sum + (n.kind === 'cluster' ? n.count : 1), 0);
    expect(represented).toBe(1000);

    // Ab Detailzoom (>= 18.5) werden alle im Ausschnitt einzeln dargestellt
    const detailed = clusterTrees(trees.slice(0, 30), { zoom: 19 });
    expect(detailed.every((n) => n.kind === 'tree')).toBe(true);
  });

  it('glättet Kompasswinkel über den 0°/360°-Übergang und formatiert Himmelsrichtungen', () => {
    const wrapped = smoothHeading(356, 4, 0.5);
    expect(wrapped).toBeCloseTo(0, 5);
    const wrappedBack = smoothHeading(3, 355, 0.5);
    expect(wrappedBack).toBeCloseTo(359, 5);

    expect(cardinalDirection(0)).toBe('N');
    expect(cardinalDirection(44)).toBe('NO');
    expect(cardinalDirection(90)).toBe('O');
    expect(cardinalDirection(180)).toBe('S');
    expect(cardinalDirection(270)).toBe('W');
    expect(formatHeading(42)).toBe('NO 42°');
    expect(formatDistance(18.4)).toBe('18 m');
    expect(formatDistance(1450)).toBe('1,5 km');
  });
});
