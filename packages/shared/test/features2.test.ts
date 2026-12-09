import { describe, expect, it } from 'vitest';

import {
  buildCSV,
  buildGPX,
  buildGraftCSV,
  buildKML,
  buildMeadowReportCSV,
  builtinVarietyId,
  currentDetermination,
  downgradePulledRow,
  formatHarvest,
  graftFieldsFromDeterminations,
  harvestToKg,
  isUuid,
  legacyDeterminationId,
  PHOTO_KIND_VALUES,
  pollinationWarnings,
  protectLegacyPush,
  similarBloom,
  sortTasks,
  summarizeReport,
  SYNC_DATA_VERSION,
  SYNC_FIELDS,
  SYNC_REFS,
  SYNC_TABLES,
  syncTablesFor,
  taskCounts,
  taskState,
  VARIETY_SEED,
  varietySeedFingerprint,
  xmlEscape,
  type ExportGraft,
  type ExportTree,
  type PollinationTree,
  type ReportLog,
} from '../src';

/**
 * Minimale XML-Wohlgeformtheitsprüfung (ohne DOM): Tags paarweise geschlossen,
 * Attribute in Anführungszeichen, keine rohen < oder & im Text.
 */
function wellFormed(xml: string): boolean {
  const body = xml.replace(/^<\?xml[^?]*\?>\s*/, '');
  const stack: string[] = [];
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|([^<]+)|(<)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (m[6]) return false; // „<“ ohne gültiges Tag
    if (m[5] != null) {
      if (/&(?!(amp|lt|gt|quot|apos);)/.test(m[5])) return false;
      continue;
    }
    if (/&(?!(amp|lt|gt|quot|apos);)/.test(m[3])) return false;
    if (m[1]) {
      if (stack.pop() !== m[2]) return false;
    } else if (!m[4]) stack.push(m[2]);
  }
  return stack.length === 0;
}

const tree = (o: Partial<ExportTree> = {}): ExportTree => ({
  id: 't1', short_id: 'AB12C', label: '7', meadow_name: 'Wiese <Nord> & Süd', varieties: 'Boskoop, „Roter“ vom Bach', worst_status: 'verdacht',
  planting_year: 1950, stem_form: 'hochstamm', rootstock: null, last_cut: '2025-02-01', lat: 49.1234567, lng: 8.7654321,
  position_source: 'gps', gps_accuracy: 3, notes: 'Zeile1\nZeile2 "x" \u0001', species: 'apfel', ...o,
});

describe('Bestimmungshistorie', () => {
  const d = (id: string, date: string, status: string, extra: Record<string, unknown> = {}) => ({ id, date, status, determined_by: null, variety_id: null, notes: null, created_at: date, ...extra });

  it('maßgeblich ist die jüngste Bestimmung mit Ergebnis', () => {
    const list = [d('a', '2020-09-01', 'verdacht', { variety_id: 'v1' }), d('b', '2022-10-01', 'gesichert', { variety_id: 'v2' }), d('c', '2024-09-15', 'unbestimmt', { notes: 'Belegfrüchte an X gesendet' })];
    expect(currentDetermination(list)?.id).toBe('b');
    // Nur Verlaufsschritte: dann der jüngste
    expect(currentDetermination([d('x', '2024-01-01', 'unbestimmt'), d('y', '2025-01-01', 'unbestimmt')])?.id).toBe('y');
    // Gelöschte zählen nicht
    expect(currentDetermination([...list, d('z', '2025-01-01', 'saemling', { deleted_at: 'x' })])?.id).toBe('b');
    // Gleiches Datum: später angelegte gewinnt
    expect(currentDetermination([d('p', '2024-01-01', 'verdacht', { created_at: '2024-01-01T10:00' }), d('q', '2024-01-01', 'gesichert', { created_at: '2024-01-01T11:00' })])?.id).toBe('q');
    expect(currentDetermination([])).toBeNull();
  });

  it('leitet die Felder der Sorte am Baum ab; Sorte nur aus der gerade gespeicherten Bestimmung', () => {
    const list = [d('a', '2020-09-01', 'verdacht', { variety_id: 'v1', determined_by: 'Kartiererin', notes: 'Kelch offen' }), d('b', '2023-10-01', 'gesichert', { variety_id: 'v2', determined_by: 'Pomologe B' })];
    expect(graftFieldsFromDeterminations(list)).toEqual({ status: 'gesichert', determined_at: '2023-10-01', determined_by: 'Pomologe B', determination_notes: null });
    expect(graftFieldsFromDeterminations(list, 'b').variety_id).toBe('v2');
    expect(graftFieldsFromDeterminations(list, 'a').variety_id).toBeUndefined(); // a ist nicht maßgeblich
    expect(graftFieldsFromDeterminations([])).toEqual({ status: 'unbestimmt', determined_at: null, determined_by: null, determination_notes: null });
  });

  it('feste ID der übernommenen Bestimmung ist eine gültige UUID und entspricht der SQL-Abbildung', () => {
    const g = '3f2b8c1e-1d2a-4c3b-9a8f-0123456789ab';
    expect(legacyDeterminationId(g)).toBe('de7e8c1e-1d2a-4c3b-9a8f-0123456789ab');
    expect(isUuid(legacyDeterminationId(g))).toBe(true);
    expect(legacyDeterminationId(g)).toBe('de7e' + g.slice(4)); // = 'de7e' || substr(id, 5)
  });
});

describe('Ernte mit Einheiten', () => {
  it('rechnet in kg um', () => {
    expect(harvestToKg(3, 'kiste')).toBe(45);
    expect(harvestToKg(2, 'zentner')).toBe(100);
    expect(harvestToKg(4, 'sack')).toBe(100);
    expect(harvestToKg(100, 'l_saft')).toBe(150);
    expect(harvestToKg(12.34, 'kg')).toBe(12.3);
    expect(harvestToKg(5, null)).toBe(5);
    expect(harvestToKg(null, 'kiste')).toBeNull();
  });

  it('zeigt Menge, Einheit und Umrechnung; veraltete Menge fällt auf kg zurück', () => {
    expect(formatHarvest({ kg: 45, amount: 3, unit: 'kiste' })).toBe('3 Kisten (≈ 45 kg)');
    expect(formatHarvest({ kg: 150, amount: 100, unit: 'l_saft' })).toBe('100 l Saft (≈ 150 kg)');
    expect(formatHarvest({ kg: 12.5 })).toBe('12,5 kg');
    expect(formatHarvest({ kg: 60, amount: 3, unit: 'kiste' })).toBe('60 kg'); // kg von älterer App geändert
    expect(formatHarvest({ kg: null })).toBe('');
  });
});

describe('Befruchter-Hinweis', () => {
  // ca. 0,0009° Breite ≈ 100 m
  const t = (id: string, lat: number, varieties: PollinationTree['varieties'], o: Partial<PollinationTree> = {}): PollinationTree => ({ id, lat, lng: 8, species: 'apfel', tree_status: 'lebend', varieties, ...o });
  const boskoop = { name: 'Boskoop', ploidy: 3, bloom: 'mittel' };

  it('warnt bei triploider Sorte ohne diploiden Befruchter im Umkreis', () => {
    expect(pollinationWarnings([t('a', 49, [boskoop])])).toEqual([{ tree_id: 'a', varieties: ['Boskoop'] }]);
  });

  it('keine Warnung mit passendem Befruchter in 100 m (auch unbekannte Ploidie/Blüte)', () => {
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.0005, [{ name: 'Cox', ploidy: 2, bloom: 'mittel' }])])).toEqual([]);
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.0005, [{ name: 'Unbekannt', ploidy: null, bloom: null }])])).toEqual([]);
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.0005, [{ name: 'Frühe', ploidy: 2, bloom: 'frueh_mittel' }])])).toEqual([]);
    // eigener diploider Ast am selben Baum
    expect(pollinationWarnings([t('a', 49, [boskoop, { name: 'Goldparmäne', ploidy: 2, bloom: 'mittel_spaet' }])])).toEqual([]);
  });

  it('warnt, wenn der Befruchter zu weit weg, triploid, anderer Art, abgegangen oder zu früh blühend ist', () => {
    const cox = { name: 'Cox', ploidy: 2, bloom: 'mittel' };
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.002, [cox])])).toHaveLength(1);
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.0005, [{ name: 'Gravensteiner', ploidy: 3, bloom: 'mittel' }])])).toHaveLength(2);
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.0005, [cox], { species: 'birne' })])).toHaveLength(1);
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.0005, [cox], { tree_status: 'gefaellt' })])).toHaveLength(1);
    expect(pollinationWarnings([t('a', 49, [boskoop]), t('b', 49.0005, [{ name: 'Früh', ploidy: 2, bloom: 'frueh' }])])).toHaveLength(1);
    // Bäume ohne Position oder abgegangene triploide Bäume werden nicht gemeldet
    expect(pollinationWarnings([t('a', 49, [boskoop], { lat: null }), t('c', 49, [boskoop], { tree_status: 'abgestorben' })])).toEqual([]);
  });

  it('ähnliche Blütezeit = höchstens eine Stufe Abstand', () => {
    expect(similarBloom('frueh', 'frueh_mittel')).toBe(true);
    expect(similarBloom('frueh', 'mittel')).toBe(false);
    expect(similarBloom('spaet', null)).toBe(true);
  });
});

describe('Pflegeplanung', () => {
  it('Status überfällig / anstehend / geplant / erledigt', () => {
    const today = '2026-12-09';
    expect(taskState({ due: '2026-12-01', done_at: null }, today)).toBe('overdue');
    expect(taskState({ due: '2026-12-09', done_at: null }, today)).toBe('due');
    expect(taskState({ due: '2026-12-23', done_at: null }, today)).toBe('due');
    expect(taskState({ due: '2026-12-24', done_at: null }, today)).toBe('planned');
    expect(taskState({ due: '2026-01-01', done_at: '2026-01-02' }, today)).toBe('done');
    const sorted = sortTasks(
      [
        { id: 'p', due: '2027-03-01', done_at: null },
        { id: 'd', due: '2026-01-01', done_at: '2026-01-05' },
        { id: 'o', due: '2026-11-01', done_at: null },
        { id: 'n', due: '2026-12-10', done_at: null },
      ],
      today,
    );
    expect(sorted.map((x) => x.id)).toEqual(['o', 'n', 'p', 'd']);
    expect(taskCounts(sorted, today)).toEqual({ overdue: 1, due: 1, planned: 1, done: 1 });
  });
});

describe('Exporte für die Sortenkartierung', () => {
  it('CSV je Baum mit lesbarem Bestimmungsstatus', () => {
    const csv = buildCSV([tree()]);
    expect(csv.split('\n')[1]).toContain(';Vermutet;');
    expect(csv).not.toContain(';verdacht;');
  });

  it('CSV je Sorte am Baum: eine Zeile je Sorte, Labels, Escaping', () => {
    const g = (o: Partial<ExportGraft>): ExportGraft => ({
      tree_id: 't1', short_id: 'AB12C', label: '7', meadow_name: 'Wiese; Nord', lat: 49.5, lng: -8.25, variety_name: 'Schöner aus Boskoop', working_name: null,
      is_main: 1, graft_year: null, crown_section: null, status: 'gesichert', determined_at: '2024-10-01', determined_by: 'Dr. Apfel',
      determination_notes: '=HYPERLINK("x")', species: 'apfel', tree_status: 'lebend', bloom: 'mittel', ploidy: 3, determination_method: 'belegfruechte', determination_count: 2, ...o,
    });
    const csv = buildGraftCSV([g({}), g({ variety_name: null, working_name: 'Roter vom Bach', status: 'saemling', is_main: 0, ploidy: null, bloom: null, determination_method: null })]);
    const lines = csv.replace('﻿', '').split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0].split(';')).toContain('Bestimmungsstatus');
    expect(lines[1]).toContain('"Wiese; Nord"');
    expect(lines[1]).toContain(';Gesichert;');
    expect(lines[1]).toContain(';Belegfrüchte;');
    expect(lines[1]).toContain(';triploid;');
    expect(lines[1]).toContain(';mittel;');
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`); // Formel entschärft, Anführungszeichen verdoppelt
    expect(lines[1]).toContain('49,5000000;-8,2500000');
    expect(lines[2]).toContain(';Sämling;');
    expect(lines[2]).toContain(';Roter vom Bach;nein;');
  });

  it('KML ist wohlgeformt, escaped und nutzt lon,lat', () => {
    const kml = buildKML([tree(), tree({ id: 't2', short_id: 'ZZ9', lat: null, lng: null })], [{ id: 'm', name: 'A & B', polygon: [{ lat: 49, lng: 8 }, { lat: 49.001, lng: 8 }, { lat: 49.001, lng: 8.001 }], tree_count: 1, notes: '<b>' }]);
    expect(wellFormed(kml)).toBe(true);
    expect(kml).toContain('<kml xmlns="http://www.opengis.net/kml/2.2">');
    expect(kml).toContain('<coordinates>8.7654321,49.1234567,0</coordinates>');
    expect(kml).toContain('Wiese &lt;Nord&gt; &amp; Süd');
    expect(kml).toContain('<styleUrl>#st-verdacht</styleUrl>');
    expect(kml).toContain('8,49,0 8,49.001,0 8.001,49.001,0 8,49,0'); // Polygon geschlossen
    expect(kml).not.toContain('\u0001');
    expect((kml.match(/<Placemark>/g) ?? []).length).toBe(2); // Fläche + Baum mit Position
  });

  it('GPX ist wohlgeformt und enthält Wegpunkte', () => {
    const gpx = buildGPX([tree(), tree({ id: 't2', lat: null, lng: null })]);
    expect(wellFormed(gpx)).toBe(true);
    expect(gpx).toContain('<gpx version="1.1" creator="PomoKat" xmlns="http://www.topografix.com/GPX/1/1">');
    expect(gpx).toContain('<wpt lat="49.1234567" lon="8.7654321">');
    expect((gpx.match(/<wpt /g) ?? []).length).toBe(1);
    expect(gpx).toContain('<name>7 · Boskoop, „Roter“ vom Bach</name>');
  });

  it('xmlEscape', () => {
    expect(xmlEscape(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;');
    expect(xmlEscape(null)).toBe('');
    expect(wellFormed('<a><b>x &amp; y</b></a>')).toBe(true);
    expect(wellFormed('<a><b>x & y</b></a>')).toBe(false);
    expect(wellFormed('<a><b></a></b>')).toBe(false);
  });
});

describe('Maßnahmennachweis', () => {
  const log = (o: Partial<ReportLog>): ReportLog => ({ date: '2026-02-10', type: 'erhaltungsschnitt', tree_id: 't1', short_id: 'AB12C', label: '1', duration_min: 60, kg: null, author: 'Hans, Grete', user_name: 'Anna', notes: null, ...o });
  const logs = [log({}), log({ tree_id: 't2', label: '2', duration_min: 30 }), log({ type: 'ertrag', date: '2026-10-01', kg: 45, amount: 3, unit: 'kiste', duration_min: null })];

  it('Summen je Maßnahme', () => {
    const s = summarizeReport(logs);
    const cut = s.find((r) => r.type === 'erhaltungsschnitt')!;
    expect(cut).toMatchObject({ entries: 2, trees: 2, minutes: 90 });
    expect(s.find((r) => r.type === 'ertrag')!.kg).toBe(45);
  });

  it('CSV mit Flächenangaben, Einträgen und Summen', () => {
    const csv = buildMeadowReportCSV({ name: 'Mühlbach', parcel: 'Flur 3; Flst. 12', funding_program: 'VNP', contract_number: '42', managed_since: '2015', tree_count: 12 }, logs, '2026-01-01', '2026-12-31');
    const lines = csv.replace('﻿', '').split('\n');
    expect(lines[0]).toBe('Maßnahmennachweis;Mühlbach');
    expect(lines[1]).toBe('Zeitraum;01.01.2026 – 31.12.2026');
    expect(csv).toContain('Gemarkung / Flurstück;"Flur 3; Flst. 12"');
    expect(csv).toContain('Bewirtschaftung seit;2015');
    expect(csv).toContain('10.02.2026;Erhaltungsschnitt;AB12C;1;');
    expect(csv).toContain('Anna, Hans, Grete');
    expect(csv).toContain('3 Kisten (≈ 45 kg)');
    expect(csv).toContain('Erhaltungsschnitt;2;2;1,5;');
  });
});

describe('Datenstand 3 und Kompatibilität', () => {
  it('neue Tabellen, Felder und Referenzen', () => {
    expect(SYNC_DATA_VERSION).toBe(3);
    expect(SYNC_TABLES.indexOf('determinations')).toBeGreaterThan(SYNC_TABLES.indexOf('grafts'));
    expect(SYNC_TABLES.indexOf('tasks')).toBeGreaterThan(SYNC_TABLES.indexOf('logs'));
    expect(SYNC_REFS.determinations).toContainEqual(['graft_id', 'grafts']);
    expect(SYNC_REFS.tasks).toContainEqual(['meadow_id', 'meadows']);
    expect(SYNC_FIELDS.logs).toEqual(expect.arrayContaining(['amount', 'unit']));
    expect(SYNC_FIELDS.meadows).toEqual(expect.arrayContaining(['parcel', 'funding_program', 'contract_number', 'managed_since']));
    expect(SYNC_FIELDS.varieties).toEqual(expect.arrayContaining(['bloom', 'ploidy']));
    expect(PHOTO_KIND_VALUES).toEqual(expect.arrayContaining(['laengsschnitt', 'querschnitt', 'bluete', 'blatt', 'habitus']));
  });

  it('ältere Clients bekommen keine neuen Tabellen', () => {
    expect(syncTablesFor(1)).not.toContain('determinations');
    expect(syncTablesFor(2)).not.toContain('tasks');
    expect(syncTablesFor(3)).toEqual([...SYNC_TABLES]);
  });

  it('neue Fotoarten werden für Datenstand < 3 als „Frucht“ geliefert und nicht zurückgeschrieben', () => {
    const row = { id: 'p', kind: 'laengsschnitt' };
    expect(downgradePulledRow('photos', row, 2).kind).toBe('frucht');
    expect(downgradePulledRow('photos', row, 1).kind).toBe('frucht');
    expect(downgradePulledRow('photos', row, 3).kind).toBe('laengsschnitt');
    expect(downgradePulledRow('photos', { id: 'p', kind: 'kelch' }, 1).kind).toBe('kelch');
    expect(row.kind).toBe('laengsschnitt'); // Original unverändert
    // Alte App schickt den Ersatzwert zurück → verworfen; echte Änderung geht durch
    expect(protectLegacyPush('photos', { kind: 'frucht', caption: 'x' }, { kind: 'laengsschnitt' }, 2)).toEqual({ caption: 'x' });
    expect(protectLegacyPush('photos', { kind: 'schaden' }, { kind: 'laengsschnitt' }, 2)).toEqual({ kind: 'schaden' });
    expect(protectLegacyPush('photos', { kind: 'frucht' }, { kind: 'laengsschnitt' }, 3)).toEqual({ kind: 'frucht' });
    // Grafts-Abbildung für Datenstand 1 bleibt
    expect(downgradePulledRow('grafts', { id: 'g', status: 'saemling', variety_id: null, working_name: null }, 2).status).toBe('saemling');
    expect(downgradePulledRow('grafts', { id: 'g', status: 'saemling', variety_id: null, working_name: null }, 1).status).toBe('unbestimmt');
  });
});

describe('Blütezeit und Ploidie der mitgelieferten Sorten', () => {
  const byNo = (n: number) => VARIETY_SEED.find((v) => v.id === builtinVarietyId(n))!;

  it('belegte triploide und diploide Sorten', () => {
    for (const n of [3, 11, 16, 17, 18, 19, 21, 26, 30, 32, 74]) expect(byNo(n).ploidy, byNo(n).name).toBe(3);
    for (const n of [1, 5, 8, 10, 12, 29, 31]) expect(byNo(n).ploidy, byNo(n).name).toBe(2);
    expect(byNo(16).bloom).toBe('mittel');
    expect(byNo(5).bloom).toBe('frueh');
    expect(byNo(28).bloom).toBeUndefined(); // Topaz: nicht belegt
  });

  it('andere Obstarten bleiben leer, Werte sind gültig, Prüfsumme reagiert', () => {
    for (const v of VARIETY_SEED) {
      if ((v.species ?? 'apfel') !== 'apfel') expect(v.ploidy ?? v.bloom ?? null, v.name).toBeNull();
      if (v.ploidy != null) expect([2, 3]).toContain(v.ploidy);
    }
    const base = VARIETY_SEED.slice(0, 3);
    expect(varietySeedFingerprint(base)).not.toBe(varietySeedFingerprint(base.map((v, i) => (i === 0 ? { ...v, bloom: 'spaet' as const } : v))));
  });
});
