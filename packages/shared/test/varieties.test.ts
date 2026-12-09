import { describe, expect, it } from 'vitest';

import { SPECIES_VALUES } from '../src/constants';
import { builtinVarietyId, isBuiltinVarietyId, seedVarietyColumns, VARIETY_SEED, varietySeedFingerprint } from '../src/varieties';

const norm = (s: string) => s.trim().toLocaleLowerCase('de');
const synonymsOf = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);

/** Namen der ursprünglich vergebenen IDs – dürfen sich nie ändern (Zuordnungen in grafts.variety_id). */
const FIXED_NAMES: Record<number, string> = {
  1: 'Weißer Klarapfel', 2: 'James Grieve', 3: 'Gravensteiner', 4: 'Dülmener Rosenapfel', 5: 'Geheimrat Dr. Oldenburg',
  6: 'Danziger Kantapfel', 7: 'Kardinal Bea', 8: 'Cox Orange', 9: 'Elstar', 10: 'Goldparmäne', 11: 'Jakob Lebel',
  12: 'Landsberger Renette', 13: 'Prinz Albrecht von Preußen', 14: 'Rote Sternrenette', 15: 'Schafsnase',
  16: 'Schöner aus Boskoop', 17: 'Kaiser Wilhelm', 18: 'Rheinischer Winterrambur', 19: 'Rheinischer Bohnapfel',
  20: 'Bittenfelder Sämling', 21: 'Brettacher', 22: 'Freiherr von Berlepsch', 23: 'Finkenwerder Herbstprinz',
  24: 'Hauxapfel', 25: 'Idared', 26: 'Jonagold', 27: 'Roter Eiserapfel', 28: 'Topaz', 29: 'Winterglockenapfel',
  30: 'Zabergäu Renette', 31: 'Ontario', 32: 'Roter Boskoop',
};

describe('Mitgelieferte Sortenliste (VARIETY_SEED)', () => {
  it('IDs sind eindeutig, fortlaufend und im Builtin-Bereich', () => {
    VARIETY_SEED.forEach((v, i) => {
      expect(v.id).toBe(builtinVarietyId(i + 1));
      expect(isBuiltinVarietyId(v.id)).toBe(true);
    });
    expect(new Set(VARIETY_SEED.map((v) => v.id)).size).toBe(VARIETY_SEED.length);
  });

  it('bestehende IDs behalten ihre Sorte', () => {
    for (const [n, name] of Object.entries(FIXED_NAMES)) {
      expect(VARIETY_SEED.find((v) => v.id === builtinVarietyId(Number(n)))?.name).toBe(name);
    }
  });

  it('Namen sind eindeutig und kollidieren nicht mit Synonymen anderer Sorten', () => {
    const names = new Map<string, string>();
    for (const v of VARIETY_SEED) {
      expect(names.has(norm(v.name)), `doppelter Name ${v.name}`).toBe(false);
      names.set(norm(v.name), v.id);
    }
    const synonyms = new Map<string, string>();
    for (const v of VARIETY_SEED) {
      for (const s of synonymsOf(v.synonyms)) {
        const owner = names.get(norm(s));
        expect(owner === undefined || owner === v.id, `Synonym „${s}“ von ${v.name} ist Name einer anderen Sorte`).toBe(true);
        const prev = synonyms.get(norm(s));
        expect(prev === undefined || prev === v.id, `Synonym „${s}“ mehrfach vergeben`).toBe(true);
        synonyms.set(norm(s), v.id);
      }
    }
  });

  it('Pflichtwerte sind plausibel', () => {
    for (const v of VARIETY_SEED) {
      expect(Number.isInteger(v.ripening) && v.ripening >= 1 && v.ripening <= 12, v.name).toBe(true);
      for (const f of [v.name, v.eating, v.taste, v.usage]) expect(f.trim().length, v.name).toBeGreaterThan(0);
      expect(v.name).toBe(v.name.trim());
    }
  });

  it('Roter Boskoop ist eine eigene Sorte, kein Synonym von Schöner aus Boskoop', () => {
    const boskoop = VARIETY_SEED.find((v) => v.name === 'Schöner aus Boskoop')!;
    expect(synonymsOf(boskoop.synonyms).map(norm)).not.toContain('roter boskoop');
    expect(VARIETY_SEED.filter((v) => v.name === 'Roter Boskoop')).toHaveLength(1);
  });

  it('Prüfsumme ist stabil und ändert sich bei jeder inhaltlichen Änderung', () => {
    const fp = varietySeedFingerprint();
    expect(varietySeedFingerprint()).toBe(fp);
    const changed = VARIETY_SEED.map((v, i) => (i === 0 ? { ...v, taste: `${v.taste}!` } : v));
    expect(varietySeedFingerprint(changed)).not.toBe(fp);
    expect(varietySeedFingerprint(VARIETY_SEED.slice(1))).not.toBe(fp);
  });

  it('Spaltenwerte', () => {
    expect(seedVarietyColumns({ id: 'x', name: 'A', ripening: 9, eating: 'Okt', taste: 't', usage: 'u' })).toEqual({
      name: 'A', synonyms: null, ripening_month: 9, eating_ripeness: 'Okt', taste: 't', usage: 'u', species: 'apfel', notes: null, bloom: null, ploidy: null,
    });
    expect(seedVarietyColumns({ id: 'x', name: 'B', ripening: 8, eating: 'Aug', taste: 't', usage: 'u', species: 'birne', notes: 'n' })).toMatchObject({
      species: 'birne', notes: 'n',
    });
  });

  it('Obstarten sind gültig, Äpfel zuerst (IDs 1–113), danach andere Arten', () => {
    for (const v of VARIETY_SEED) if (v.species) expect(SPECIES_VALUES, v.name).toContain(v.species);
    VARIETY_SEED.slice(0, 113).forEach((v) => expect(v.species ?? 'apfel', v.name).toBe('apfel'));
    const byId = (n: number) => VARIETY_SEED.find((v) => v.id === builtinVarietyId(n))!;
    expect(byId(114).name).toBe('Bunte Julibirne');
    expect(byId(114).species).toBe('birne');
    expect(VARIETY_SEED.filter((v) => v.species === 'birne').length).toBeGreaterThanOrEqual(20);
    for (const sp of ['suesskirsche', 'sauerkirsche', 'zwetschge', 'mirabelle', 'quitte', 'walnuss'] as const) {
      expect(VARIETY_SEED.some((v) => v.species === sp), sp).toBe(true);
    }
  });

  it('Hinweise stehen im Notizfeld statt im Code-Kommentar', () => {
    expect(VARIETY_SEED.find((v) => v.name === 'Freiherr von Berlepsch')?.notes).toMatch(/Vitamin-C/);
    expect(VARIETY_SEED.find((v) => v.name === 'Schafsnase')?.notes).toMatch(/Sammelname/);
    expect(varietySeedFingerprint(VARIETY_SEED.map((v, i) => (i === 0 ? { ...v, notes: 'x' } : v)))).not.toBe(varietySeedFingerprint());
    expect(varietySeedFingerprint(VARIETY_SEED.map((v, i) => (i === 0 ? { ...v, species: 'birne' as const } : v)))).not.toBe(varietySeedFingerprint());
  });
});
