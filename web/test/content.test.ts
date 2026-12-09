import { DatabaseSync } from 'node:sqlite';

import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { builtinVarietyId, statusFromRank, statusRankSql } from '@pomokat/shared';
import { db, sqlClient } from '@/lib/db';
import { getTree } from '@/lib/data/queries';
import { cleanFields } from '@/lib/data/validate';
import { ch, makeUser, push, resetDb, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

describe('Kronenform und Stammform', () => {
  it('Altwerte Spindel/Spalier werden in crown_form überführt', () => {
    expect(cleanFields('trees', { stem_form: 'spindel' })).toEqual({ stem_form: null, crown_form: 'spindel' });
    expect(cleanFields('trees', { stem_form: 'spalier', crown_form: 'hohlkrone' })).toEqual({ stem_form: null, crown_form: 'hohlkrone' });
    expect(cleanFields('trees', { stem_form: 'hochstamm', crown_form: 'pyramidenkrone' })).toEqual({ stem_form: 'hochstamm', crown_form: 'pyramidenkrone' });
    expect(() => cleanFields('trees', { crown_form: 'kugel' })).toThrow();
  });

  it('crown_form wird synchronisiert und gelesen', async () => {
    const anna = await makeUser('anna');
    const t = uuid();
    const [r] = await push(anna, ch('trees', t, { short_id: 'aaaaa', stem_form: 'halbstamm', crown_form: 'oeschberg_palmer' }));
    expect(r.status).toBe('ok');
    const tree = await getTree(anna.id, t);
    expect(tree?.crown_form).toBe('oeschberg_palmer');
    // Ältere App sendet noch „spindel“ als Stammform: jüngste Eingabe gewinnt, also Kronenform Spindel
    const [r2] = await push(anna, { table: 'trees', id: t, fields: { stem_form: 'spindel', updated_at: '2026-02-01T00:00:00.000Z' } });
    expect(r2.status).toBe('ok');
    const [row] = await db.execute<{ stem_form: string | null; crown_form: string | null }>(sql`SELECT stem_form, crown_form FROM trees WHERE id = ${t}`);
    expect(row).toEqual({ stem_form: null, crown_form: 'spindel' });
  });
});

describe('Neue Bestimmungsstatus und Pflegemaßnahmen', () => {
  it('werden angenommen und beim schlechtesten Status richtig eingeordnet', async () => {
    const anna = await makeUser('anna');
    const t = uuid();
    const g1 = uuid();
    const g2 = uuid();
    const res = await push(
      anna,
      ch('trees', t, { short_id: 'aaaaa' }),
      ch('grafts', g1, { tree_id: t, variety_id: builtinVarietyId(16), status: 'gesichert' }),
      ch('grafts', g2, { tree_id: t, status: 'unterlage' }),
      ch('logs', uuid(), { tree_id: t, type: 'pflanzschnitt', date: '2026-03-01' }),
      ch('logs', uuid(), { tree_id: t, type: 'baumscheibe', date: '2026-04-01' }),
    );
    expect(res.map((r) => r.status)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
    let tree = await getTree(anna.id, t);
    expect(tree?.worst_status).toBe('unterlage');
    expect(tree?.last_cut).toBe('2026-03-01');
    await push(anna, { table: 'grafts', id: g1, fields: { status: 'verdacht', updated_at: '2026-05-01T00:00:00.000Z' } });
    tree = await getTree(anna.id, t);
    expect(tree?.worst_status).toBe('verdacht');
    const [bad] = await push(anna, ch('grafts', uuid(), { tree_id: t, status: 'vermutet' }));
    expect(bad.status).toBe('invalid');
  });
});

describe('Status-Rang in SQLite (App)', () => {
  it('liefert denselben schlechtesten Status wie in der Cloud', () => {
    const s = new DatabaseSync(':memory:');
    s.exec(`CREATE TABLE grafts (tree_id TEXT, status TEXT)`);
    const ins = s.prepare(`INSERT INTO grafts VALUES (?, ?)`);
    for (const [t, st] of [['a', 'gesichert'], ['a', 'saemling'], ['b', 'gesichert'], ['c', 'nicht_bestimmbar'], ['c', 'verdacht'], ['d', 'neu']]) ins.run(t, st);
    const rows = s.prepare(`SELECT tree_id, MIN(${statusRankSql('status')}) AS r FROM grafts GROUP BY tree_id ORDER BY tree_id`).all() as { tree_id: string; r: number }[];
    expect(rows.map((x) => statusFromRank(x.r))).toEqual(['saemling', 'gesichert', 'verdacht', 'unbestimmt']);
  });
});
