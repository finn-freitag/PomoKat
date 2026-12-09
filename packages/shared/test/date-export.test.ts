import { describe, expect, it } from 'vitest';

import { isValidIsoDate, parseGermanDate, relativeFromNow } from '../src/date';
import { buildCSV, csvCell, exportStamp, type ExportTree } from '../src/export';
import { normalizeSearch, matchesSearch } from '../src/search';
import { isValidTileTemplate, resolveTileSource } from '../src/tileSources';

const now = new Date(2026, 11, 9, 12, 0, 0);

describe('parseGermanDate', () => {
  it('liest gültige Eingaben', () => {
    expect(parseGermanDate('3.10.2025', now)).toBe('2025-10-03');
    expect(parseGermanDate('03.10.25', now)).toBe('2025-10-03');
    expect(parseGermanDate('2025-10-03', now)).toBe('2025-10-03');
    expect(parseGermanDate(' 2025 ', now)).toBe('2025-01-01');
    expect(parseGermanDate('29.02.2024', now)).toBe('2024-02-29');
  });
  it('lehnt ungültige Kalendertage und Formate ab', () => {
    expect(parseGermanDate('32.13.2025', now)).toBeNull();
    expect(parseGermanDate('29.02.2025', now)).toBeNull();
    expect(parseGermanDate('31.04.2025', now)).toBeNull();
    expect(parseGermanDate('3.10.202', now)).toBeNull();
    expect(parseGermanDate('2025-02-30', now)).toBeNull();
    expect(parseGermanDate('heute', now)).toBeNull();
  });
  it('zweistellige Jahre: bis zum aktuellen Jahr 20xx, darüber 19xx', () => {
    expect(parseGermanDate('3.10.26', now)).toBe('2026-10-03');
    expect(parseGermanDate('3.10.99', now)).toBe('1999-10-03');
  });
  it('isValidIsoDate prüft den Datumsteil', () => {
    expect(isValidIsoDate('2026-02-28T10:00:00Z')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
  });
});

describe('relativeFromNow (lokales Kalenderdatum)', () => {
  it('kurz nach Mitternacht ist gestern „gestern“', () => {
    const justAfterMidnight = new Date(2026, 11, 9, 0, 30, 0);
    expect(relativeFromNow('2026-12-08', justAfterMidnight)).toBe('gestern');
    expect(relativeFromNow('2026-12-09', justAfterMidnight)).toBe('heute');
    expect(relativeFromNow('2026-11-29', now)).toBe('vor 10 Tagen');
    expect(relativeFromNow(null, now)).toBe('nie');
  });
});

describe('Export', () => {
  it('schützt vor Formel-Injection, lässt Zahlen unverändert', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('@SUMME')).toBe("'@SUMME");
    expect(csvCell('-12,5')).toBe('-12,5');
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell('a\rb')).toBe('"a\rb"');
  });
  it('CSV mit Dezimalkomma und Selbstpflücken-Spalte', () => {
    const t: ExportTree = { id: '1', short_id: 'abcde', label: '1', meadow_name: null, varieties: null, worst_status: null, planting_year: null, stem_form: null, rootstock: null, last_cut: null, lat: 51.1657, lng: -7.5, position_source: null, gps_accuracy: null, notes: null, self_pick: true };
    const [header, row] = buildCSV([t]).slice(1).split('\n');
    expect(header).toContain('Selbstpflücken');
    expect(row).toContain(';ja;51,1657000;-7,5000000;');
  });
  it('Dateiname nutzt das lokale Datum', () => {
    expect(exportStamp(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
  });
});

describe('Suche', () => {
  it('toleriert Umlaut-Schreibweisen, Akzente und Großschreibung', () => {
    expect(normalizeSearch('Goldparmäne')).toBe(normalizeSearch('Goldparmaene'));
    expect(matchesSearch('goldparmane', 'Goldparmäne')).toBe(true);
    expect(matchesSearch('GRAVENSTEINER', 'Gravensteiner')).toBe(true);
    expect(matchesSearch('Boskoop', 'Schöner aus Boskoop')).toBe(true);
    expect(matchesSearch('strasse', 'Straße')).toBe(true);
    expect(matchesSearch('', null)).toBe(true);
    expect(matchesSearch('xyz', 'Elstar', null)).toBe(false);
  });
});

describe('Kachelquellen', () => {
  it('prüft eigene Vorlagen', () => {
    expect(isValidTileTemplate('https://x.org/{z}/{x}/{y}.png')).toBe(true);
    expect(isValidTileTemplate('https://x.org/{z}/{y}/{x}.png')).toBe(true);
    expect(isValidTileTemplate('http://x.org/{z}/{x}/{y}.png')).toBe(false);
    expect(isValidTileTemplate('https://x.org/tiles.png')).toBe(false);
  });
  it('eigene URLs bekommen getrennte Cache-IDs', () => {
    const a = resolveTileSource('custom', 'https://a.org/{z}/{x}/{y}.png');
    const b = resolveTileSource('custom', 'https://b.org/{z}/{x}/{y}.png');
    expect(a.id).not.toBe(b.id);
    expect(a.id).toBe(resolveTileSource('custom', ' https://a.org/{z}/{x}/{y}.png ').id);
    expect(a.id.startsWith('custom-')).toBe(true);
  });
});
