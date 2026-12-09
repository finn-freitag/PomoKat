import { DatabaseSync } from 'node:sqlite';

import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { BUILTIN_VARIETY_UPSERT_SQL, builtinVarietyId, builtinVarietyUpsertParams, VARIETY_SEED } from '@pomokat/shared';
import { db, sqlClient } from '@/lib/db';
import { applyChanges } from '@/lib/data/mutate';
import { filterTree, type RawTree } from '@/lib/data/publicFilter';
import { getStats, getTree, listTrees } from '@/lib/data/queries';
import { cleanFields } from '@/lib/data/validate';
import { pull } from '@/lib/sync/pull';
import { ch, makeUser, push, resetDb, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

describe('Validierung der neuen Felder', () => {
  it('Obstart, Zustand, Vitalität, Pflegezustand', () => {
    expect(cleanFields('trees', { species: 'birne', tree_status: 'abgestorben', status_date: '2026-03-01', vitality: 3, care_state: 'verwildert' })).toEqual({
      species: 'birne', tree_status: 'abgestorben', status_date: '2026-03-01', vitality: 3, care_state: 'verwildert',
    });
    expect(cleanFields('trees', { species: null, tree_status: null })).toEqual({ species: 'apfel', tree_status: 'lebend' });
    expect(() => cleanFields('trees', { species: 'banane' })).toThrow();
    expect(() => cleanFields('trees', { tree_status: 'tot' })).toThrow();
    expect(() => cleanFields('trees', { vitality: 5 })).toThrow();
    expect(() => cleanFields('trees', { care_state: 'super' })).toThrow();
    expect(() => cleanFields('trees', { status_date: '2026-13-01' })).toThrow();
    expect(cleanFields('varieties', { species: 'quitte', notes: 'Birnenquitte' })).toEqual({ species: 'quitte', notes: 'Birnenquitte' });
  });

  it('Maße mit Plausibilitätsgrenzen und Rundung', () => {
    expect(cleanFields('trees', { trunk_circumference_cm: '182.4', trunk_height_cm: 180, tree_height_m: 8.26, crown_diameter_m: '9,5'.replace(',', '.') })).toEqual({
      trunk_circumference_cm: 182, trunk_height_cm: 180, tree_height_m: 8.3, crown_diameter_m: 9.5,
    });
    expect(cleanFields('trees', { tree_height_m: '' })).toEqual({ tree_height_m: null });
    expect(() => cleanFields('trees', { trunk_circumference_cm: 0 })).toThrow(/Stammumfang/);
    expect(() => cleanFields('trees', { trunk_circumference_cm: 5000 })).toThrow();
    expect(() => cleanFields('trees', { tree_height_m: 120 })).toThrow(/Baumhöhe/);
    expect(() => cleanFields('trees', { crown_diameter_m: -1 })).toThrow();
    expect(() => cleanFields('trees', { trunk_height_cm: 'hoch' })).toThrow();
    expect(cleanFields('trees', { planting_year_estimated: true })).toEqual({ planting_year_estimated: 1 });
  });

  it('Schäden und Habitat: unbekannte Werte verworfen, ungültige Grade abgelehnt', () => {
    expect(cleanFields('trees', { damages: { mistel: 3, schorf: 1, zukunft: 2 } })).toEqual({ damages: { mistel: 3, schorf: 1 } });
    expect(cleanFields('trees', { damages: '{"feuerbrand":2}' })).toEqual({ damages: { feuerbrand: 2 } });
    expect(cleanFields('trees', { damages: {} })).toEqual({ damages: null });
    expect(() => cleanFields('trees', { damages: { mistel: 4 } })).toThrow();
    expect(() => cleanFields('trees', { damages: ['schorf'] })).toThrow();
    expect(cleanFields('trees', { habitat: ['nisthilfe', 'hoehlen', 'hoehlen', 'neu'] })).toEqual({ habitat: ['hoehlen', 'nisthilfe'] });
    expect(cleanFields('trees', { habitat: [] })).toEqual({ habitat: null });
    expect(() => cleanFields('trees', { habitat: 'hoehlen' })).toThrow();
  });

  it('neue Pflegemaßnahmen Befund, Abgang, Nachpflanzung', () => {
    for (const type of ['befund', 'abgang', 'nachpflanzung']) expect(cleanFields('logs', { type, date: '2026-05-01' }).type).toBe(type);
  });
});

describe('Datenbank: Migration, Speichern, Lesen', () => {
  it('Altbestand und Bäume älterer Apps sind Apfel und lebend', async () => {
    const anna = await makeUser('anna');
    const t = uuid();
    // ältere App: keine neuen Felder
    await push(anna, ch('trees', t, { short_id: 'aaaaa' }));
    const tree = await getTree(anna.id, t);
    expect(tree).toMatchObject({ species: 'apfel', tree_status: 'lebend', planting_year_estimated: 0, damages: null, habitat: null });
    const [v] = await db.execute<{ species: string; notes: string | null }>(sql`SELECT species, notes FROM varieties WHERE id = ${builtinVarietyId(22)}`);
    expect(v.species).toBe('apfel');
    expect(v.notes).toMatch(/Vitamin-C/);
    const [pear] = await db.execute<{ species: string; name: string }>(sql`SELECT species, name FROM varieties WHERE id = ${builtinVarietyId(114)}`);
    expect(pear).toEqual({ species: 'birne', name: 'Bunte Julibirne' });
  });

  it('speichert alle neuen Felder und blendet Abgegangene in den Zählern aus', async () => {
    const anna = await makeUser('anna');
    const a = uuid(), b = uuid();
    const res = await push(
      anna,
      ch('trees', a, { short_id: 'aaaab', species: 'birne', trunk_circumference_cm: 210, tree_height_m: 12, crown_diameter_m: 10, measured_at: '2026-04-01', damages: { mistel: 2 }, habitat: ['hoehlen'], vitality: 2, care_state: 'pflegerueckstand' }),
      ch('trees', b, { short_id: 'aaaac', tree_status: 'gefaellt', status_date: '2026-01-15' }),
    );
    expect(res.map((r) => r.status)).toEqual(['ok', 'ok']);
    const tree = await getTree(anna.id, a);
    expect(tree).toMatchObject({ species: 'birne', trunk_circumference_cm: 210, tree_height_m: 12, damages: { mistel: 2 }, habitat: ['hoehlen'], vitality: 2 });
    expect((await listTrees(anna.id)).length).toBe(2); // Liste enthält alle, der Filter blendet aus
    const stats = await getStats(anna.id);
    expect(stats.trees).toBe(1);
    expect(stats.gone).toBe(1);
    // JSON-Felder unverändert → keine neue server_seq
    const [before] = await db.execute<{ server_seq: number }>(sql`SELECT server_seq FROM trees WHERE id = ${a}`);
    await push(anna, { table: 'trees', id: a, fields: { damages: { mistel: 2 }, habitat: ['hoehlen'], updated_at: '2026-06-01T00:00:00.000Z' } });
    const [after] = await db.execute<{ server_seq: number }>(sql`SELECT server_seq FROM trees WHERE id = ${a}`);
    expect(after.server_seq).toBe(before.server_seq);
  });
});

describe('Kompatibilität mit älteren Apps (Datenstand 1)', () => {
  async function setup() {
    const anna = await makeUser('anna');
    const t = uuid(), g = uuid();
    await push(anna, ch('trees', t, { short_id: 'bbbbb' }), ch('grafts', g, { tree_id: t, status: 'saemling', variety_id: builtinVarietyId(114) }));
    return { anna, t, g };
  }

  it('Pull ohne data_version bildet neue Status ab, mit Datenstand 2 nicht', async () => {
    const { anna, g } = await setup();
    const legacy = await pull(anna.id, 0, null, 1000, 1);
    const lg = legacy.changes.find((c) => c.row.id === g)!.row;
    expect(lg.status).toBe('unbestimmt');
    expect(lg.working_name).toBe('Bunte Julibirne');
    const current = await pull(anna.id, 0, null, 1000, 2);
    const cg = current.changes.find((c) => c.row.id === g)!.row;
    expect(cg.status).toBe('saemling');
    expect(cg.working_name).toBeNull();
    // neue Baumfelder werden mitgeliefert (alte Apps ignorieren unbekannte Felder)
    expect(current.changes.find((c) => c.table === 'trees')!.row.species).toBe('apfel');
  });

  it('Push der Ersatzwerte durch eine alte App überschreibt nichts', async () => {
    const { anna, g } = await setup();
    const [r] = await applyChanges(anna, [{ table: 'grafts', id: g, fields: { status: 'unbestimmt', working_name: 'Bunte Julibirne', crown_section: 'Süd', updated_at: '2026-03-01T00:00:00.000Z' } }], 1);
    expect(r.status).toBe('ok');
    const [row] = await db.execute<{ status: string; working_name: string | null; crown_section: string }>(sql`SELECT status, working_name, crown_section FROM grafts WHERE id = ${g}`);
    expect(row).toEqual({ status: 'saemling', working_name: null, crown_section: 'Süd' });
    // echte Änderung in der alten App wird übernommen
    await applyChanges(anna, [{ table: 'grafts', id: g, fields: { status: 'gesichert', updated_at: '2026-03-02T00:00:00.000Z' } }], 1);
    const [row2] = await db.execute<{ status: string }>(sql`SELECT status FROM grafts WHERE id = ${g}`);
    expect(row2.status).toBe('gesichert');
  });

  it('neue App (Datenstand 2) kann bewusst auf unbestimmt zurücksetzen', async () => {
    const { anna, g } = await setup();
    await applyChanges(anna, [{ table: 'grafts', id: g, fields: { status: 'unbestimmt', updated_at: '2026-03-01T00:00:00.000Z' } }], 2);
    const [row] = await db.execute<{ status: string }>(sql`SELECT status FROM grafts WHERE id = ${g}`);
    expect(row.status).toBe('unbestimmt');
  });
});

describe('Öffentliche Sicht', () => {
  const base: RawTree = {
    id: 't', short_id: 'ccccc', label: '1', meadow_id: null, lat: 50, lng: 8, planting_year: 1950, stem_form: 'hochstamm', sponsorship: null,
    visibility: { listed: true }, self_pick: null, species: 'birne', tree_status: 'abgestorben', planting_year_estimated: 1,
    trunk_circumference_cm: 200, tree_height_m: 10, crown_diameter_m: null, vitality: 4, care_state: 'verwildert', damages: { mistel: 3 }, habitat: ['hoehlen'],
  };
  it('Obstart nur mit Sorten-Freigabe, Maße mit Pflanzjahr-Freigabe, Zustand/Schäden/Habitat nie', () => {
    const t = filterTree(base, null, null, [])!;
    expect(t.species).toBe('Birne');
    expect(t.measures).toEqual({ trunk_circumference_cm: 200, tree_height_m: 10, crown_diameter_m: null });
    expect(t.planting_year_estimated).toBe(true);
    expect(t.gone).toBe(true);
    const json = JSON.stringify(t);
    for (const k of ['vitality', 'care_state', 'damages', 'habitat', 'mistel', 'hoehlen', 'verwildert']) expect(json).not.toContain(k);
    const hidden = filterTree({ ...base, visibility: { listed: true, variety: false, plantingYear: false } }, null, null, [])!;
    expect(hidden.species).toBeNull();
    expect(hidden.measures).toBeNull();
    expect(hidden.planting_year_estimated).toBe(false);
  });
});

describe('Sortenabgleich der App mit Obstart und Notizen (SQLite, Migration v4)', () => {
  it('ergänzt Spalten und füllt Birnen und Notizen', () => {
    const s = new DatabaseSync(':memory:');
    // Stand vor Migration v4
    s.exec(`CREATE TABLE varieties (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, synonyms TEXT, ripening_month INTEGER,
      eating_ripeness TEXT, taste TEXT, usage TEXT, is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)`);
    s.prepare(`INSERT INTO varieties VALUES ('custom', 'Meine Birne', NULL, 9, NULL, NULL, NULL, 1, 'a', 'a', NULL)`).run();
    // Migration v4 (wie mobile/src/db/db.ts)
    s.exec(`ALTER TABLE varieties ADD COLUMN species TEXT NOT NULL DEFAULT 'apfel'; ALTER TABLE varieties ADD COLUMN notes TEXT;`);
    // Migration v5: Blütezeit/Ploidie
    s.exec(`ALTER TABLE varieties ADD COLUMN bloom TEXT; ALTER TABLE varieties ADD COLUMN ploidy INTEGER;`);
    const st = s.prepare(BUILTIN_VARIETY_UPSERT_SQL);
    for (const v of VARIETY_SEED) st.run(...builtinVarietyUpsertParams(v, 't1'));
    const pear = s.prepare(`SELECT species FROM varieties WHERE id = ?`).get(builtinVarietyId(114)) as { species: string };
    expect(pear.species).toBe('birne');
    const berlepsch = s.prepare(`SELECT notes FROM varieties WHERE id = ?`).get(builtinVarietyId(22)) as { notes: string };
    expect(berlepsch.notes).toMatch(/Vitamin-C/);
    expect((s.prepare(`SELECT species FROM varieties WHERE id = 'custom'`).get() as { species: string }).species).toBe('apfel');
  });
});
