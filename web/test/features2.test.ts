import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { APP_LEGACY_DETERMINATIONS_SQL, APP_MIGRATION_V5_SQL, builtinVarietyId, legacyDeterminationId } from '@pomokat/shared';
import { db, sqlClient } from '@/lib/db';
import { graftCsvFor, kmlFor, meadowReportFor, reportPeriod } from '@/lib/data/export';
import { applyChanges } from '@/lib/data/mutate';
import { listTasks } from '@/lib/data/queries';
import { cleanFields } from '@/lib/data/validate';
import { pull } from '@/lib/sync/pull';
import { ch, makeUser, push, resetDb, share, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

describe('Validierung (Datenstand 3)', () => {
  it('Erntemenge mit Einheit: kg wird serverseitig umgerechnet', () => {
    expect(cleanFields('logs', { amount: 3, unit: 'kiste', kg: 1 })).toEqual({ amount: 3, unit: 'kiste', kg: 45 });
    expect(cleanFields('logs', { amount: '2', unit: 'zentner' })).toEqual({ amount: 2, unit: 'zentner', kg: 100 });
    expect(cleanFields('logs', { amount: null, unit: 'kiste', kg: 7 })).toEqual({ amount: null, unit: null, kg: 7 });
    expect(cleanFields('logs', { kg: 12 })).toEqual({ kg: 12 });
    expect(() => cleanFields('logs', { unit: 'fass' })).toThrow();
    expect(() => cleanFields('logs', { amount: -1 })).toThrow();
  });

  it('Bestimmungen, Aufgaben, Sorten- und Flächenfelder', () => {
    expect(cleanFields('determinations', { date: '2025-10-01', status: 'gesichert', method: 'belegfruechte', sample_count: '5' })).toEqual({ date: '2025-10-01', status: 'gesichert', method: 'belegfruechte', sample_count: 5 });
    expect(() => cleanFields('determinations', { date: null })).toThrow(/date/);
    expect(() => cleanFields('determinations', { date: '2025-10-01', method: 'raten' })).toThrow();
    expect(() => cleanFields('determinations', { date: '2025-10-01', status: 'vielleicht' })).toThrow();
    expect(cleanFields('tasks', { type: 'erziehungsschnitt', due: '2027-02-01', done_at: null })).toEqual({ type: 'erziehungsschnitt', due: '2027-02-01', done_at: null });
    expect(() => cleanFields('tasks', { type: 'erziehungsschnitt' , due: '' })).toThrow(/due/);
    expect(() => cleanFields('tasks', { type: 'tanzen', due: '2027-02-01' })).toThrow();
    expect(cleanFields('varieties', { bloom: 'mittel_spaet', ploidy: 3 })).toEqual({ bloom: 'mittel_spaet', ploidy: 3 });
    expect(() => cleanFields('varieties', { ploidy: 4 })).toThrow();
    expect(() => cleanFields('varieties', { bloom: 'sommer' })).toThrow();
    expect(cleanFields('meadows', { parcel: 'Flur 3', managed_since: '2015', funding_program: 'VNP', contract_number: 'A-1' })).toEqual({ parcel: 'Flur 3', managed_since: '2015', funding_program: 'VNP', contract_number: 'A-1' });
    expect(() => cleanFields('meadows', { managed_since: '15.03.2015' })).toThrow();
    expect(cleanFields('photos', { kind: 'laengsschnitt' })).toEqual({ kind: 'laengsschnitt' });
  });
});

describe('Bestimmungshistorie (Cloud)', () => {
  async function setup() {
    const anna = await makeUser('anna');
    const t = uuid(), g = uuid();
    await push(anna, ch('trees', t, { short_id: 'ccccc' }), ch('grafts', g, { tree_id: t, status: 'unbestimmt' }));
    return { anna, t, g };
  }

  it('legt Bestimmungen an, prüft Sorte am Baum und Rechte, löscht mit', async () => {
    const { anna, t, g } = await setup();
    const d1 = uuid();
    const [r1] = await push(anna, ch('determinations', d1, { tree_id: t, graft_id: g, date: '2025-10-01', status: 'verdacht', variety_id: builtinVarietyId(16), method: 'vor_ort' }));
    expect(r1.status).toBe('ok');
    // Sorte eines anderen Baums → ungültig
    const t2 = uuid(), g2 = uuid();
    await push(anna, ch('trees', t2, { short_id: 'ddddd' }), ch('grafts', g2, { tree_id: t2 }));
    const [r2] = await push(anna, ch('determinations', uuid(), { tree_id: t, graft_id: g2, date: '2025-10-01', status: 'gesichert' }));
    expect(r2.status).toBe('invalid');
    // Lesefreigabe darf nichts anlegen, Bearbeiten-Freigabe schon
    const ben = await makeUser('ben');
    await share(anna, ben, 'tree', t, 'read');
    expect((await push(ben, ch('determinations', uuid(), { tree_id: t, graft_id: g, date: '2025-11-01', status: 'gesichert' })))[0].status).toBe('forbidden');
    // Unveränderliche Zuordnung
    await push(anna, { table: 'determinations', id: d1, fields: { graft_id: g2, notes: 'x', updated_at: '2026-02-01T00:00:00.000Z' } });
    const [row] = await db.execute<{ graft_id: string; notes: string }>(sql`SELECT graft_id, notes FROM determinations WHERE id = ${d1}`);
    expect(row).toEqual({ graft_id: g, notes: 'x' });
    // Sorte gelöscht → Historie gelöscht
    await push(anna, { table: 'grafts', id: g, fields: { deleted_at: '2026-03-01T00:00:00.000Z', updated_at: '2026-03-01T00:00:00.000Z' } });
    const [del] = await db.execute<{ deleted_at: string | null }>(sql`SELECT deleted_at FROM determinations WHERE id = ${d1}`);
    expect(del.deleted_at).not.toBeNull();
  });

  it('Migration übernimmt bisherige Bestimmungsangaben mit fester ID (idempotent)', async () => {
    const { anna, t } = await setup();
    const g1 = uuid(), g2 = uuid(), g3 = uuid();
    await push(
      anna,
      ch('grafts', g1, { tree_id: t, status: 'gesichert', variety_id: builtinVarietyId(16), determined_at: '2019-09-30', determined_by: 'Pomologe A', determination_notes: 'Kelch offen' }),
      ch('grafts', g2, { tree_id: t, status: 'unbestimmt', determination_notes: 'Belegfrüchte gesendet' }),
      ch('grafts', g3, { tree_id: t, status: 'unbestimmt' }),
    );
    const file = readFileSync(path.join(process.cwd(), 'drizzle/0005_features2_determinations_tasks.sql'), 'utf8');
    const backfill = file.split('--> statement-breakpoint').at(-1)!;
    await db.execute(sql.raw(backfill));
    await db.execute(sql.raw(backfill)); // zweimal: keine Doppelungen
    const rows = await db.execute<{ id: string; graft_id: string; date: string; status: string; variety_id: string | null; determined_by: string | null; notes: string | null; owner_id: string }>(
      sql`SELECT id, graft_id, date, status, variety_id, determined_by, notes, owner_id FROM determinations ORDER BY date`,
    );
    expect(rows).toHaveLength(2);
    const r1 = rows.find((r) => r.graft_id === g1)!;
    expect(r1).toMatchObject({ id: legacyDeterminationId(g1), date: '2019-09-30', status: 'gesichert', variety_id: builtinVarietyId(16), determined_by: 'Pomologe A', notes: 'Kelch offen', owner_id: anna.id });
    const r2 = rows.find((r) => r.graft_id === g2)!;
    expect(r2).toMatchObject({ id: legacyDeterminationId(g2), status: 'unbestimmt', variety_id: null, notes: 'Belegfrüchte gesendet' });
  });

  it('Pull: Datenstand 3 bekommt die Historie, ältere Apps nicht; neue Fotoarten als „Frucht“', async () => {
    const { anna, t, g } = await setup();
    const p = uuid();
    await push(anna, ch('determinations', uuid(), { tree_id: t, graft_id: g, date: '2025-10-01', status: 'verdacht' }), ch('photos', p, { tree_id: t, kind: 'laengsschnitt', taken_at: '2025-10-01' }));
    const v3 = await pull(anna.id, 0, null, 1000, 3);
    expect(v3.changes.some((c) => c.table === 'determinations')).toBe(true);
    expect(v3.changes.find((c) => c.row.id === p)!.row.kind).toBe('laengsschnitt');
    const v2 = await pull(anna.id, 0, null, 1000, 2);
    expect(v2.changes.some((c) => c.table === 'determinations' || c.table === 'tasks')).toBe(false);
    expect(v2.changes.find((c) => c.row.id === p)!.row.kind).toBe('frucht');
    // Eine alte App schickt „frucht“ zurück: gespeicherter Wert bleibt
    await applyChanges(anna, [{ table: 'photos', id: p, fields: { kind: 'frucht', caption: 'Schnitt', updated_at: '2026-01-02T00:00:00.000Z' } }], 2);
    const [row] = await db.execute<{ kind: string; caption: string }>(sql`SELECT kind, caption FROM photos WHERE id = ${p}`);
    expect(row).toEqual({ kind: 'laengsschnitt', caption: 'Schnitt' });
  });
});

describe('Pflegeplanung (Cloud)', () => {
  it('Baum- und Flächen-Aufgaben mit Rechten, Sichtbarkeit und Löschkaskade', async () => {
    const anna = await makeUser('anna');
    const ben = await makeUser('ben');
    const carl = await makeUser('carl');
    const m = uuid(), t = uuid();
    await push(anna, ch('meadows', m, { name: 'Mühlbach', polygon: [] }), ch('trees', t, { short_id: 'eeeee', meadow_id: m }));
    await share(anna, ben, 'meadow', m, 'edit');
    await share(anna, carl, 'meadow', m, 'read');
    const k1 = uuid(), k2 = uuid();
    // Ben (Bearbeiten) plant für die Fläche, Carl (Lesen) darf nicht
    const [r1] = await push(ben, ch('tasks', k1, { meadow_id: m, type: 'erhaltungsschnitt', due: '2027-02-01' }));
    expect(r1.status).toBe('ok');
    expect((await push(carl, ch('tasks', uuid(), { meadow_id: m, type: 'mistel', due: '2027-02-01' })))[0].status).toBe('forbidden');
    // Baum-Aufgabe: Fläche wird ignoriert, Eigentümer = Baum-Eigentümerin
    const [r2] = await push(anna, ch('tasks', k2, { tree_id: t, meadow_id: m, type: 'wuehlmaus', due: '2026-01-01' }));
    expect(r2.status).toBe('ok');
    const rows = await db.execute<{ id: string; owner_id: string; meadow_id: string | null }>(sql`SELECT id, owner_id, meadow_id FROM tasks ORDER BY id`);
    expect(rows.every((r) => r.owner_id === anna.id)).toBe(true);
    expect(rows.find((r) => r.id === k2)!.meadow_id).toBeNull();
    // Unbekannte Fläche → später erneut senden; ohne Ziel → ungültig
    expect((await push(anna, ch('tasks', uuid(), { meadow_id: uuid(), type: 'mistel', due: '2027-01-01' })))[0].status).toBe('retry');
    expect((await push(anna, ch('tasks', uuid(), { type: 'mistel', due: '2027-01-01' })))[0].status).toBe('invalid');
    // Sichtbarkeit: Carl sieht beide (Flächenfreigabe), fremder Nutzer nichts
    expect((await listTasks(carl.id)).map((x) => x.id).sort()).toEqual([k1, k2].sort());
    expect(await listTasks((await makeUser('dora')).id)).toEqual([]);
    const carlPull = await pull(carl.id, 0, null, 1000, 3);
    expect(carlPull.changes.filter((c) => c.table === 'tasks')).toHaveLength(2);
    // Baum gelöscht → Baum-Aufgabe gelöscht; Fläche gelöscht → Flächen-Aufgabe gelöscht
    await push(anna, { table: 'trees', id: t, fields: { deleted_at: '2026-05-01T00:00:00.000Z', updated_at: '2026-05-01T00:00:00.000Z' } });
    await push(anna, { table: 'meadows', id: m, fields: { deleted_at: '2026-05-01T00:00:00.000Z', updated_at: '2026-05-01T00:00:00.000Z' } });
    const left = await db.execute(sql`SELECT id FROM tasks WHERE deleted_at IS NULL`);
    expect(left).toHaveLength(0);
  });
});

describe('Exporte und Maßnahmennachweis (Cloud)', () => {
  it('nur sichtbare Daten, je Sorte, KML, Nachweis mit Zeitraum', async () => {
    const anna = await makeUser('anna');
    const ben = await makeUser('ben');
    const m = uuid(), t = uuid(), g = uuid();
    await push(
      anna,
      ch('meadows', m, { name: 'Obstwiese <Süd>', polygon: [{ lat: 49, lng: 8 }, { lat: 49.001, lng: 8 }, { lat: 49.001, lng: 8.001 }], parcel: 'Flur 3', funding_program: 'VNP' }),
      ch('trees', t, { short_id: 'fffff', meadow_id: m, label: '1', lat: 49.0005, lng: 8.0005 }),
      ch('grafts', g, { tree_id: t, status: 'gesichert', variety_id: builtinVarietyId(16) }),
      ch('logs', uuid(), { tree_id: t, type: 'erhaltungsschnitt', date: '2026-02-01', duration_min: 90 }),
      ch('logs', uuid(), { tree_id: t, type: 'ertrag', date: '2026-10-01', amount: 2, unit: 'zentner' }),
      ch('logs', uuid(), { tree_id: t, type: 'mistel', date: '2025-01-01' }),
    );
    const csv = await graftCsvFor(anna.id);
    expect(csv).toContain('Schöner aus Boskoop');
    expect(csv).toContain(';Gesichert;');
    expect(csv).toContain(';triploid;');
    expect(await graftCsvFor(ben.id)).not.toContain('Boskoop');
    const kml = await kmlFor(anna.id);
    expect(kml).toContain('Obstwiese &lt;Süd&gt;');
    expect(kml).toContain('8.0005,49.0005,0');

    const { from, to } = reportPeriod(new URLSearchParams({ from: '2026-01-01', to: '2026-12-31' }));
    const r = await meadowReportFor(anna.id, m, from, to);
    expect(r!.logs).toHaveLength(2); // Mistel 2025 liegt außerhalb
    expect(r!.csv).toContain('Gemarkung / Flurstück;Flur 3');
    expect(r!.csv).toContain('2 Ztr. (≈ 100 kg)');
    expect(r!.csv).toContain('Erhaltungsschnitt;1;1;1,5;');
    expect(await meadowReportFor(ben.id, m, from, to)).toBeNull();
    expect(reportPeriod({ from: '2026-02-30', to: 'x' })).toEqual({ from: null, to: null });
  });
});

describe('App-Migration v5 (SQLite)', () => {
  it('legt Tabellen an und übernimmt Bestimmungen: lokal neue als dirty, synchronisierte über den Abgleich', () => {
    const s = new DatabaseSync(':memory:');
    // Minimaler Stand v4 der relevanten Tabellen (wie mobile/src/db/db.ts)
    s.exec(`
      CREATE TABLE meadows (id TEXT PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE varieties (id TEXT PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE trees (id TEXT PRIMARY KEY, meadow_id TEXT);
      CREATE TABLE grafts (id TEXT PRIMARY KEY, tree_id TEXT NOT NULL, variety_id TEXT, status TEXT NOT NULL DEFAULT 'unbestimmt',
        determined_at TEXT, determined_by TEXT, determination_notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
        server_seq INTEGER, owner_id TEXT, created_by TEXT, user_name TEXT);
      CREATE TABLE logs (id TEXT PRIMARY KEY, tree_id TEXT, kg REAL);
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
    `);
    const g1 = '11111111-1111-4111-8111-111111111111', g2 = '22222222-2222-4222-8222-222222222222', g3 = '33333333-3333-4333-8333-333333333333';
    s.exec(`INSERT INTO trees VALUES ('t', NULL); INSERT INTO varieties VALUES ('v', 'Boskoop')`);
    s.exec('PRAGMA foreign_keys = ON');
    s.prepare(`INSERT INTO grafts (id, tree_id, variety_id, status, determined_at, determined_by, created_at, updated_at, server_seq) VALUES (?, 't', 'v', 'verdacht', '2020-09-01', 'Kartierer', '2020-01-01T00:00:00Z', 'u', NULL)`).run(g1);
    s.prepare(`INSERT INTO grafts (id, tree_id, status, determination_notes, created_at, updated_at, server_seq, owner_id) VALUES (?, 't', 'gesichert', 'Belege', '2021-05-05T00:00:00Z', 'u', 17, 'owner')`).run(g2);
    s.prepare(`INSERT INTO grafts (id, tree_id, status, created_at, updated_at) VALUES (?, 't', 'unbestimmt', 'c', 'u')`).run(g3);
    // Verweise auf lokal fehlende Sorte bzw. fehlenden Baum (Abgleich ohne FK-Prüfung) dürfen die Migration nicht scheitern lassen
    const g4 = '44444444-4444-4444-8444-444444444444', g5 = '55555555-5555-4555-8555-555555555555';
    s.exec('PRAGMA foreign_keys = OFF');
    s.prepare(`INSERT INTO grafts (id, tree_id, variety_id, status, created_at, updated_at) VALUES (?, 't', 'fehlt', 'gesichert', '2022-01-01T00:00:00Z', 'u')`).run(g4);
    s.prepare(`INSERT INTO grafts (id, tree_id, status, created_at, updated_at) VALUES (?, 'kein-baum', 'gesichert', '2023-01-01T00:00:00Z', 'u')`).run(g5);
    s.exec('PRAGMA foreign_keys = ON');
    s.exec(APP_MIGRATION_V5_SQL);
    s.prepare(APP_LEGACY_DETERMINATIONS_SQL).run();
    s.prepare(APP_LEGACY_DETERMINATIONS_SQL).run(); // idempotent
    const rows = s.prepare(`SELECT id, graft_id, date, status, variety_id, determined_by, notes, dirty, local_rev, owner_id FROM determinations ORDER BY date`).all() as Record<string, unknown>[];
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatchObject({ id: legacyDeterminationId(g4), status: 'gesichert', variety_id: null });
    expect(rows[0]).toMatchObject({ id: legacyDeterminationId(g1), date: '2020-09-01', status: 'verdacht', variety_id: 'v', determined_by: 'Kartierer', dirty: '*', local_rev: 1 });
    expect(rows[1]).toMatchObject({ id: legacyDeterminationId(g2), date: '2021-05-05', status: 'gesichert', notes: 'Belege', dirty: null, local_rev: 0, owner_id: 'owner' });
    // neue Spalten vorhanden
    s.exec(`INSERT INTO tasks (id, meadow_id, type, due, created_at, updated_at) VALUES ('k', NULL, 'mistel', '2027-01-01', 'a', 'a')`);
    s.exec(`UPDATE logs SET amount = 1, unit = 'kiste'`);
    s.exec(`UPDATE meadows SET parcel = 'x', funding_program = 'y', contract_number = 'z', managed_since = '2015'`);
    s.exec(`UPDATE varieties SET bloom = 'mittel', ploidy = 3`);
  });
});
