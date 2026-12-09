import { describe, expect, it } from 'vitest';

import {
  CROWN_FORMS,
  CUT_TYPES,
  emptyStatusCounts,
  isOpenStatus,
  LEGACY_STEM_CROWN_FORMS,
  LOG_TYPES,
  PUBLIC_STATUS_ORDER,
  ROOTSTOCKS,
  STATUS,
  STATUS_ORDER,
  STATUS_RANK,
  statusDef,
  statusFromRank,
  STEM_FORM_CHOICES,
  STEM_FORMS,
  worstStatusOf,
} from '../src/constants';

const sorted = (a: readonly string[]) => [...a].sort();

describe('Bestimmungsstatus', () => {
  it('alle Listen enthalten genau die bekannten Status', () => {
    const keys = sorted(Object.keys(STATUS));
    expect(sorted(STATUS_ORDER)).toEqual(keys);
    expect(sorted(STATUS_RANK)).toEqual(keys);
    expect(sorted(PUBLIC_STATUS_ORDER)).toEqual(keys);
    expect(Object.keys(emptyStatusCounts()).sort()).toEqual(keys);
  });
  it('gespeicherter Wert „verdacht“ bleibt, Anzeige „Vermutet“', () => {
    expect(STATUS.verdacht.label).toBe('Vermutet');
    expect(STATUS_ORDER.slice(0, 3)).toEqual(['unbestimmt', 'verdacht', 'gesichert']);
  });
  it('schlechtester Status eines Mehrsortenbaums', () => {
    expect(worstStatusOf([])).toBeNull();
    expect(worstStatusOf(['gesichert', 'verdacht'])).toBe('verdacht');
    expect(worstStatusOf(['gesichert', 'saemling'])).toBe('saemling');
    expect(worstStatusOf(['unterlage', 'nicht_bestimmbar'])).toBe('nicht_bestimmbar');
    expect(worstStatusOf(['gesichert', 'zukunft'])).toBe('unbestimmt');
    expect(statusFromRank(null)).toBeNull();
    expect(statusFromRank(STATUS_RANK.indexOf('gesichert'))).toBe('gesichert');
  });
  it('offen / abgeschlossen und Rückfall für unbekannte Werte', () => {
    expect(isOpenStatus('unbestimmt')).toBe(true);
    expect(isOpenStatus('verdacht')).toBe(true);
    for (const s of ['gesichert', 'nicht_bestimmbar', 'saemling', 'unterlage']) expect(isOpenStatus(s)).toBe(false);
    expect(statusDef('xyz')).toBe(STATUS.unbestimmt);
  });
});

describe('Stamm- und Kronenformen', () => {
  it('Spindel/Spalier sind nur noch Altwerte der Stammform und gültige Kronenformen', () => {
    expect(STEM_FORM_CHOICES.map((s) => s.value)).not.toContain('spindel');
    expect(STEM_FORM_CHOICES.map((s) => s.value)).not.toContain('spalier');
    for (const v of LEGACY_STEM_CROWN_FORMS) {
      expect(STEM_FORMS.find((s) => s.value === v)?.legacy).toBe(true);
      expect(CROWN_FORMS.map((c) => c.value)).toContain(v);
    }
  });
  it('Hinweise der Stammhöhen', () => {
    expect(STEM_FORMS.find((s) => s.value === 'hochstamm')?.hint).toContain('1,80');
    expect(STEM_FORMS.find((s) => s.value === 'halbstamm')?.hint).toContain('1,40');
  });
});

describe('Pflegemaßnahmen und Unterlagen', () => {
  it('Werte sind eindeutig, neue Schnittarten zählen als Schnitt', () => {
    const values = LOG_TYPES.map((l) => l.value);
    expect(new Set(values).size).toBe(values.length);
    expect(CUT_TYPES).toEqual(expect.arrayContaining(['pflanzschnitt', 'sommerschnitt', 'altbaumpflege']));
    expect(LOG_TYPES.find((l) => l.value === 'duengung')?.label).toBe('Düngung');
    expect(values).toContain('baumscheibe');
    expect(values[values.length - 1]).toBe('sonstiges');
  });
  it('Unterlagen: schwach wachsende am Ende', () => {
    expect(new Set(ROOTSTOCKS).size).toBe(ROOTSTOCKS.length);
    expect(ROOTSTOCKS.slice(-3)).toEqual(['M 26', 'M 9', 'Unbekannt']);
    expect(ROOTSTOCKS).toEqual(expect.arrayContaining(['A 2', 'M 4', 'Bittenfelder Sämling']));
  });
});
