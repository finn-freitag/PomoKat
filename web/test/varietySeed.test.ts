import { DatabaseSync } from 'node:sqlite';

import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { BUILTIN_VARIETY_UPSERT_SQL, builtinVarietyId, builtinVarietyUpsertParams, VARIETY_SEED } from '@pomokat/shared';
import { db, sqlClient } from '@/lib/db';
import { seedBuiltinVarieties } from '@/lib/db/migrate';
import { makeUser, resetDb, uuid } from './helpers';

/** App-Abgleich (mobile/src/db/db.ts) gegen eine echte SQLite-Datenbank. */
describe('Sortenabgleich der App (SQLite)', () => {
  const open = () => {
    const s = new DatabaseSync(':memory:');
    s.exec(`CREATE TABLE varieties (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, synonyms TEXT, ripening_month INTEGER,
      eating_ripeness TEXT, taste TEXT, usage TEXT, is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, species TEXT NOT NULL DEFAULT 'apfel', notes TEXT, bloom TEXT, ploidy INTEGER)`);
    return s;
  };
  const run = (s: DatabaseSync, now: string) => {
    const st = s.prepare(BUILTIN_VARIETY_UPSERT_SQL);
    for (const v of VARIETY_SEED) st.run(...builtinVarietyUpsertParams(v, now));
  };

  it('fügt neue Sorten ein, aktualisiert mitgelieferte und lässt eigene Sorten in Ruhe', () => {
    const s = open();
    // Altbestand: mitgelieferte Sorte mit veraltetem Wert, eigene Sorte mit Builtin-ID-fremder ID
    s.prepare(`INSERT INTO varieties VALUES (?, 'Rote Sternrenette', NULL, 9, 'Nov–Jan', 'alt', 'Tafel', 0, 'a', 'a', NULL, 'apfel', NULL, NULL, NULL)`).run(builtinVarietyId(14));
    s.prepare(`INSERT INTO varieties VALUES ('custom-1', 'Mein Apfel', NULL, 9, NULL, 'lecker', NULL, 1, 'a', 'a', NULL, 'apfel', NULL, NULL, NULL)`).run();
    // Eigene Sorte, die (theoretisch) eine Builtin-ID trägt, bleibt ebenfalls unverändert
    s.prepare(`INSERT INTO varieties VALUES (?, 'Eigen', NULL, 1, NULL, NULL, NULL, 1, 'a', 'a', NULL, 'apfel', NULL, NULL, NULL)`).run(builtinVarietyId(15));
    run(s, 't1');

    const count = s.prepare(`SELECT COUNT(*) AS n FROM varieties WHERE is_custom = 0`).get() as { n: number };
    expect(count.n).toBe(VARIETY_SEED.length - 1);
    const stern = s.prepare(`SELECT * FROM varieties WHERE id = ?`).get(builtinVarietyId(14)) as Record<string, unknown>;
    expect(stern.ripening_month).toBe(10);
    expect(stern.taste).toBe(VARIETY_SEED[13].taste);
    expect(stern.updated_at).toBe('t1');
    expect(stern.created_at).toBe('a');
    expect((s.prepare(`SELECT name FROM varieties WHERE id = ?`).get(builtinVarietyId(15)) as { name: string }).name).toBe('Eigen');
    expect((s.prepare(`SELECT taste FROM varieties WHERE id = 'custom-1'`).get() as { taste: string }).taste).toBe('lecker');

    // Zweiter Lauf ohne Änderung: nichts wird angefasst
    run(s, 't2');
    const touched = s.prepare(`SELECT COUNT(*) AS n FROM varieties WHERE updated_at = 't2'`).get() as { n: number };
    expect(touched.n).toBe(0);
  });
});

describe('Sortenabgleich der Cloud (Postgres)', () => {
  beforeEach(resetDb);
  afterAll(() => sqlClient.end());

  it('aktualisiert mitgelieferte Sorten und lässt eigene Sorten unverändert', async () => {
    const anna = await makeUser('anna');
    const own = uuid();
    await db.execute(sql`INSERT INTO varieties (id, owner_id, name, taste, is_custom, created_at, updated_at) VALUES (${own}, ${anna.id}, 'Annas Apfel', 'lecker', 1, 'x', 'x')`);
    await db.execute(sql`UPDATE varieties SET taste = 'alt', ripening_month = 9 WHERE id = ${builtinVarietyId(14)}`);
    await db.execute(sql`DELETE FROM varieties WHERE id = ${builtinVarietyId(32)}`);
    await seedBuiltinVarieties();
    const rows = (await db.execute(sql`SELECT id, taste, ripening_month FROM varieties WHERE owner_id IS NULL`)) as unknown as { id: string; taste: string; ripening_month: number }[];
    expect(rows).toHaveLength(VARIETY_SEED.length);
    const stern = rows.find((r) => r.id === builtinVarietyId(14))!;
    expect(stern.ripening_month).toBe(10);
    expect(stern.taste).toBe(VARIETY_SEED[13].taste);
    const mine = (await db.execute(sql`SELECT taste FROM varieties WHERE id = ${own}`)) as unknown as { taste: string }[];
    expect(mine[0].taste).toBe('lecker');
  });
});
