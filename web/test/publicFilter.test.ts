import { describe, expect, it } from 'vitest';

import { filterMeadow, filterTree, type RawGraft, type RawMeadow, type RawTree } from '@/lib/data/publicFilter';

const meadow: RawMeadow = {
  id: 'm',
  name: 'Wiese',
  polygon: [
    { lat: 50, lng: 7 },
    { lat: 50, lng: 7.002 },
    { lat: 50.002, lng: 7.002 },
  ],
  visibility: null,
  self_pick: 1,
  owner_info: 'Hof Müller',
  notes: 'Schlüssel unter dem Stein',
};
const tree: RawTree = { id: 't', short_id: 'abcde', label: '1', meadow_id: 'm', lat: 50.0011, lng: 7.0013, planting_year: 1950, stem_form: 'hochstamm', sponsorship: 'Familie X', visibility: null, self_pick: null, notes: 'geheim' };
const grafts: RawGraft[] = [{ tree_id: 't', status: 'gesichert', working_name: null, is_main: 1, variety_name: 'Boskoop', taste: 'säuerlich', usage: 'Backen', ripening_month: 10, eating_ripeness: 'Dez–Apr' }];

describe('Öffentliche Filter', () => {
  it('Standard: nichts öffentlich', () => {
    expect(filterTree(tree, meadow, null, grafts)).toBeNull();
    expect(filterMeadow(meadow, null)).toBeNull();
  });
  it('öffentlich mit ungefährer Position, Notizen/Adressen nie enthalten', () => {
    const t = filterTree(tree, meadow, { listed: true }, grafts)!;
    expect(t.position?.approx).toBe(true);
    expect(t.position?.lat).not.toBe(tree.lat);
    expect(t.sponsorship).toBeNull(); // Standard: Patenschaft aus
    expect(t.self_pick).toBe(true); // von der Fläche geerbt
    expect(t.grafts?.[0].name).toBe('Boskoop');
    const json = JSON.stringify(t) + JSON.stringify(filterMeadow(meadow, { listed: true }));
    expect(json).not.toMatch(/geheim|Müller|Schlüssel/);
  });
  it('„ungefährer“ Baum verrät die Lage einer verborgenen/ungefähren Fläche nicht', () => {
    // Fläche verborgen, Baum öffentlich mit ungefährer Position: nur die gerundete Baumposition
    const hidden = filterTree({ ...tree, visibility: { listed: true, position: 'approx' } }, { ...meadow, visibility: { position: 'hidden' } }, { listed: true }, grafts)!;
    expect(hidden.position).toEqual({ lat: 50, lng: 7, approx: true });
    // Fläche ungefähr: gerundeter Mittelpunkt (wie die Fläche selbst), nicht der exakte Schwerpunkt
    const approx = filterTree(tree, meadow, { listed: true, position: 'approx' }, grafts)!;
    const m = filterMeadow(meadow, { listed: true, position: 'approx' })!;
    expect({ lat: approx.position!.lat, lng: approx.position!.lng }).toEqual(m.center);
  });
  it('einzelne Felder abschaltbar, Baum kann privat sein', () => {
    const t = filterTree({ ...tree, visibility: { variety: false, position: 'hidden', plantingYear: false } }, meadow, { listed: true }, grafts)!;
    expect(t.grafts).toBeNull();
    expect(t.position).toBeNull();
    expect(t.planting_year).toBeNull();
    expect(filterTree({ ...tree, visibility: { listed: false } }, meadow, { listed: true }, grafts)).toBeNull();
  });
  it('Fläche ungefähr: kein Umriss', () => {
    expect(filterMeadow(meadow, { listed: true, position: 'approx' })!.polygon).toBeNull();
    expect(filterMeadow(meadow, { listed: true, position: 'exact' })!.polygon).toHaveLength(3);
  });
});
