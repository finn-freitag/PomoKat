import { describe, expect, it } from 'vitest';

import {
  damageEntries,
  formatDamages,
  formatHabitat,
  formatMeasure,
  formatPlantingYear,
  isGoneStatus,
  notGoneSql,
  rootstocksFor,
  ROOTSTOCKS,
  SELF_PICK_LABEL,
  speciesDef,
  treeStatusDef,
} from '../src/constants';
import { buildCSV, buildGeoJSON, type ExportTree } from '../src/export';
import { filterTrees, matchesTreeFilter, parseSpeciesFilter, speciesCounts, speciesFilterOptions } from '../src/filters';
import {
  downgradePulledRow,
  JSON_FIELDS,
  mergeIncoming,
  parseDataVersion,
  protectLegacyPush,
  SYNC_FIELDS,
} from '../src/sync';
import { builtinVarietyId } from '../src/varieties';

describe('Obstart', () => {
  it('Rückfall: fehlend = Apfel, unbekannt = Sonstige', () => {
    expect(speciesDef(null).value).toBe('apfel');
    expect(speciesDef('').value).toBe('apfel');
    expect(speciesDef('birne').label).toBe('Birne');
    expect(speciesDef('mispel').value).toBe('sonstige');
  });
  it('Unterlagen je Obstart', () => {
    expect(rootstocksFor('apfel')).toBe(ROOTSTOCKS);
    expect(rootstocksFor('birne')).toContain('Quitte A');
    expect(rootstocksFor('suesskirsche')).toContain('Colt');
    expect(rootstocksFor('zwetschge')).toContain('St. Julien A');
    for (const s of ['apfel', 'birne', 'quitte', 'walnuss', 'sonstige']) expect(rootstocksFor(s)).toContain('Unbekannt');
  });
  it('Selbstpflücken-Text ist obstartneutral', () => {
    expect(SELF_PICK_LABEL).not.toMatch(/Äpfel/);
  });
});

describe('Baumzustand, Maße, Schäden, Habitat', () => {
  it('abgegangen = abgestorben oder gefällt', () => {
    expect(isGoneStatus('abgestorben')).toBe(true);
    expect(isGoneStatus('gefaellt')).toBe(true);
    expect(isGoneStatus('abgaengig')).toBe(false);
    expect(isGoneStatus(null)).toBe(false);
    expect(isGoneStatus('unbekannt')).toBe(false);
    expect(treeStatusDef('xyz').value).toBe('lebend');
    expect(notGoneSql('t.tree_status')).toBe("(t.tree_status IS NULL OR t.tree_status NOT IN ('abgestorben', 'gefaellt'))");
  });
  it('Formatierung', () => {
    expect(formatMeasure('tree_height_m', 7.25)).toBe('7,3 m');
    expect(formatMeasure('trunk_circumference_cm', 182)).toBe('182 cm');
    expect(formatMeasure('crown_diameter_m', null)).toBe('–');
    expect(formatPlantingYear(1950, 1, new Date('2026-06-01'))).toBe('ca. 1950 (ca. 76 Jahre)');
    expect(formatPlantingYear(2020, 0, new Date('2026-06-01'))).toBe('2020 (6 Jahre)');
    expect(formatDamages({ mistel: 3, schorf: 1, unbekannt: 2 })).toBe('Schorf (gering), Mistel (Befallsgrad stark)');
    expect(damageEntries(null)).toEqual([]);
    expect(formatHabitat(['nisthilfe', 'hoehlen', 'neu'])).toBe('Höhlen, Nisthilfe');
  });
});

describe('Filter', () => {
  const trees = [
    { id: 1, species: 'apfel', tree_status: 'lebend' },
    { id: 2, species: 'birne', tree_status: 'abgaengig' },
    { id: 3, species: 'birne', tree_status: 'gefaellt' },
    { id: 4, species: null, tree_status: null },
  ];
  it('blendet Abgegangene standardmäßig aus', () => {
    expect(filterTrees(trees, {}).map((t) => t.id)).toEqual([1, 2, 4]);
    expect(filterTrees(trees, { showGone: true }).map((t) => t.id)).toEqual([1, 2, 3, 4]);
  });
  it('filtert nach Obstart (fehlend = Apfel)', () => {
    expect(filterTrees(trees, { species: 'apfel' }).map((t) => t.id)).toEqual([1, 4]);
    expect(filterTrees(trees, { species: 'birne', showGone: true }).map((t) => t.id)).toEqual([2, 3]);
    expect(matchesTreeFilter(trees[0], { species: 'all' })).toBe(true);
  });
  it('Zähler und Optionen', () => {
    expect(speciesCounts(trees)).toEqual([{ species: 'apfel', count: 2 }, { species: 'birne', count: 2 }]);
    expect(speciesFilterOptions([{ species: 'apfel' }])).toEqual([]);
    expect(parseSpeciesFilter('birne')).toBe('birne');
    expect(parseSpeciesFilter('x')).toBe('all');
  });
});

describe('Sync: neue Felder und ältere Clients', () => {
  it('neue Felder sind synchronisiert, Schäden/Habitat als JSON', () => {
    for (const f of ['species', 'tree_status', 'vitality', 'trunk_circumference_cm', 'damages', 'habitat']) expect(SYNC_FIELDS.trees).toContain(f);
    expect(SYNC_FIELDS.varieties).toContain('species');
    expect(SYNC_FIELDS.varieties).toContain('notes');
    expect(JSON_FIELDS.has('damages')).toBe(true);
    expect(JSON_FIELDS.has('habitat')).toBe(true);
  });

  it('Datenstand: fehlend/ungültig = 1', () => {
    expect(parseDataVersion(undefined)).toBe(1);
    expect(parseDataVersion('2')).toBe(2);
    expect(parseDataVersion('abc')).toBe(1);
    expect(parseDataVersion(0)).toBe(1);
  });

  it('Pull für Datenstand 1: neue Status → unbestimmt, unbekannte Sorte → Arbeitsname', () => {
    const row = { id: 'g', server_seq: 1, deleted_at: null, status: 'saemling', variety_id: builtinVarietyId(114), working_name: null };
    const old = downgradePulledRow('grafts', row, 1);
    expect(old.status).toBe('unbestimmt');
    expect(old.working_name).toBe('Bunte Julibirne');
    expect(row.status).toBe('saemling'); // Original unverändert
    expect(downgradePulledRow('grafts', row, 2)).toBe(row);
    expect(downgradePulledRow('grafts', { ...row, status: 'verdacht', variety_id: builtinVarietyId(5) }, 1)).toMatchObject({ status: 'verdacht', working_name: null });
    expect(downgradePulledRow('grafts', { ...row, working_name: 'Roter vom Bach' }, 1).working_name).toBe('Roter vom Bach');
  });

  it('Push von Datenstand 1: Ersatzwerte überschreiben die echten Daten nicht', () => {
    const existing = { status: 'nicht_bestimmbar', variety_id: builtinVarietyId(114), working_name: null };
    expect(protectLegacyPush('grafts', { status: 'unbestimmt', working_name: 'Bunte Julibirne', graft_year: 2000 }, existing, 1)).toEqual({ graft_year: 2000 });
    // echte Änderung wird übernommen
    expect(protectLegacyPush('grafts', { status: 'gesichert' }, existing, 1)).toEqual({ status: 'gesichert' });
    // neue Clients unverändert
    expect(protectLegacyPush('grafts', { status: 'unbestimmt' }, existing, 2)).toEqual({ status: 'unbestimmt' });
    // bekannter Status: unbestimmt ist eine echte Änderung
    expect(protectLegacyPush('grafts', { status: 'unbestimmt' }, { ...existing, status: 'verdacht' }, 1)).toEqual({ status: 'unbestimmt' });
  });

  it('ältere Clients übernehmen unbekannte Felder nicht (mergeIncoming nur über SYNC_FIELDS)', () => {
    const m = mergeIncoming('trees', { id: 't', short_id: 'ABCDE', deleted_at: null, created_at: 'a', updated_at: 'a', zukunftsfeld: 1 }, null);
    expect(m.fields).not.toHaveProperty('zukunftsfeld');
  });
});

describe('Export', () => {
  const t: ExportTree = {
    id: 'x', short_id: 'ABCDE', label: '1', meadow_name: null, varieties: 'Gute Luise', worst_status: 'gesichert', planting_year: 1960,
    stem_form: 'hochstamm', rootstock: 'Birnensämling', last_cut: null, lat: 50, lng: 8, position_source: 'gps', gps_accuracy: 3, notes: null,
    species: 'birne', tree_status: 'abgaengig', trunk_circumference_cm: 150, tree_height_m: 8.5, planting_year_estimated: 1,
    damages: { feuerbrand: 2 }, habitat: ['hoehlen'],
  };
  it('CSV enthält die neuen Spalten', () => {
    const [header, row] = buildCSV([t]).slice(1).split('\n');
    const h = header.split(';'), r = row.split(';');
    const col = (name: string) => r[h.indexOf(name)];
    expect(col('Obstart')).toBe('Birne');
    expect(col('Zustand')).toBe('Abgängig');
    expect(col('Baumhöhe (m)')).toBe('8,5');
    expect(col('Stammumfang (cm)')).toBe('150');
    expect(col('Pflanzjahr geschätzt')).toBe('ja');
    expect(col('Schäden')).toBe('Feuerbrand (Verdacht) (mittel)');
    expect(col('Habitat')).toBe('Höhlen');
  });
  it('GeoJSON enthält die neuen Eigenschaften', () => {
    const f = buildGeoJSON([t], []).features[0] as { properties: Record<string, unknown> };
    expect(f.properties.obstart).toBe('Birne');
    expect(f.properties.stammumfang_cm).toBe(150);
  });
});
