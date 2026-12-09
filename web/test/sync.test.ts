import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { db, sqlClient } from '@/lib/db';
import { pull } from '@/lib/sync/pull';
import { ch, makeUser, push, resetDb, share, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

const square = [
  { lat: 50, lng: 7 },
  { lat: 50, lng: 7.001 },
  { lat: 50.001, lng: 7.001 },
];

describe('Push: Anlegen und Rechte', () => {
  it('legt Fläche, Baum, Sorte am Baum und Eintrag an und vergibt steigende server_seq', async () => {
    const anna = await makeUser('anna');
    const m = uuid(), t = uuid(), g = uuid(), l = uuid();
    const r = await push(
      anna,
      ch('meadows', m, { name: 'Wiese', polygon: square, color: '#F2C14E', visibility: null, self_pick: 1 }),
      ch('trees', t, { short_id: 'abcde', meadow_id: m, label: '1', lat: 50.0005, lng: 7.0005 }),
      ch('grafts', g, { tree_id: t, variety_id: '00000000-0000-4000-a000-000000000008', status: 'gesichert', is_main: 1 }),
      ch('logs', l, { tree_id: t, type: 'ertrag', date: '2026-09-01', bonitur: 4, kg: 20 }),
    );
    expect(r.map((x) => x.status + (x.message ?? ''))).toEqual(['ok', 'ok', 'ok', 'ok']);
    const seqs = r.map((x) => x.server_seq!);
    expect([...seqs].sort((a, b) => a - b)).toEqual(seqs);
    const [log] = await db.execute<{ owner_id: string; user_name: string }>(sql`SELECT owner_id, user_name FROM logs WHERE id = ${l}`);
    expect(log.owner_id).toBe(anna.id);
    expect(log.user_name).toBe('ANNA');
  });

  it('vergibt bei short_id-Kollision eine neue ID und meldet sie zurück', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    await push(anna, ch('trees', uuid(), { short_id: 'kkkkk' }));
    const [r] = await push(bernd, ch('trees', uuid(), { short_id: 'kkkkk' }));
    expect(r.status).toBe('ok');
    expect(r.fix?.short_id).toBeTruthy();
    expect(r.fix?.short_id).not.toBe('kkkkk');
  });

  it('short_id ist nach dem ersten Sync unveränderlich', async () => {
    const anna = await makeUser('anna');
    const t = uuid();
    await push(anna, ch('trees', t, { short_id: 'aaaaa' }));
    await push(anna, ch('trees', t, { short_id: 'bbbbb', label: '7' }));
    const [row] = await db.execute<{ short_id: string; label: string }>(sql`SELECT short_id, label FROM trees WHERE id = ${t}`);
    expect(row).toEqual({ short_id: 'aaaaa', label: '7' });
  });

  it('verweigert Änderungen an fremden Daten ohne Freigabe', async () => {
    const anna = await makeUser('anna');
    const mallory = await makeUser('mallory');
    const t = uuid();
    await push(anna, ch('trees', t, { short_id: 'aaaaa', notes: 'privat' }));
    const [r1] = await push(mallory, ch('trees', t, { notes: 'gehackt' }));
    expect(r1.status).toBe('forbidden');
    const [r2] = await push(mallory, ch('logs', uuid(), { tree_id: t, type: 'mistel', date: '2026-01-01' }));
    expect(r2.status).toBe('forbidden');
    const [row] = await db.execute<{ notes: string }>(sql`SELECT notes FROM trees WHERE id = ${t}`);
    expect(row.notes).toBe('privat');
  });

  it('Lese-Freigabe erlaubt kein Schreiben, Bearbeiten-Freigabe schon (aber nicht Sichtbarkeit/Löschen)', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    const carla = await makeUser('carla');
    const m = uuid(), t = uuid();
    await push(anna, ch('meadows', m, { name: 'Wiese', polygon: square }), ch('trees', t, { short_id: 'aaaaa', meadow_id: m }));
    await share(anna, bernd, 'meadow', m, 'edit');
    await share(anna, carla, 'tree', t, 'read');
    expect((await push(carla, ch('logs', uuid(), { tree_id: t, type: 'mistel', date: '2026-01-01' })))[0].status).toBe('forbidden');
    const [ok] = await push(bernd, ch('logs', uuid(), { tree_id: t, type: 'mistel', date: '2026-01-01' }));
    expect(ok.status).toBe('ok');
    await push(bernd, ch('trees', t, { label: '9', visibility: { listed: true }, deleted_at: '2026-02-01T00:00:00.000Z' }));
    const [row] = await db.execute<{ label: string; visibility: unknown; deleted_at: string | null; owner_id: string }>(sql`SELECT label, visibility, deleted_at, owner_id FROM trees WHERE id = ${t}`);
    expect(row.label).toBe('9');
    expect(row.visibility).toBeNull();
    expect(row.deleted_at).toBeNull();
    // Neuer Baum eines Bearbeiters auf fremder Fläche gehört dem Flächeneigentümer
    const t2 = uuid();
    await push(bernd, ch('trees', t2, { short_id: 'ccccc', meadow_id: m }));
    const [t2row] = await db.execute<{ owner_id: string; created_by: string }>(sql`SELECT owner_id, created_by FROM trees WHERE id = ${t2}`);
    expect(t2row).toEqual({ owner_id: anna.id, created_by: bernd.id });
  });

  it('ungültige Felder werden abgewiesen', async () => {
    const anna = await makeUser('anna');
    const [r] = await push(anna, ch('trees', uuid(), { short_id: 'aaaaa', stem_form: 'riesig' }));
    expect(r.status).toBe('invalid');
    const [r2] = await push(anna, ch('logs', uuid(), { type: 'mistel', date: '2026-01-01' }));
    expect(r2.status).toBe('invalid');
  });
});

describe('Konfliktregeln', () => {
  it('Last-Write-Wins pro Feld (Reihenfolge beim Server)', async () => {
    const anna = await makeUser('anna');
    const t = uuid();
    await push(anna, ch('trees', t, { short_id: 'aaaaa', label: '1', notes: 'a', rootstock: 'M 7' }));
    // Zwei Geräte ändern verschiedene Felder desselben Baums
    await push(anna, ch('trees', t, { label: '2' }));
    await push(anna, ch('trees', t, { notes: 'b' }));
    const [row] = await db.execute<{ label: string; notes: string; rootstock: string }>(sql`SELECT label, notes, rootstock FROM trees WHERE id = ${t}`);
    expect(row).toEqual({ label: '2', notes: 'b', rootstock: 'M 7' });
  });

  it('Löschung hat Vorrang: spätere Änderungen beleben nichts wieder', async () => {
    const anna = await makeUser('anna');
    const t = uuid(), l = uuid();
    await push(anna, ch('trees', t, { short_id: 'aaaaa' }), ch('logs', l, { tree_id: t, type: 'mistel', date: '2026-01-01' }));
    await push(anna, ch('trees', t, { deleted_at: '2026-03-01T00:00:00.000Z' }));
    const [r] = await push(anna, ch('trees', t, { label: 'neu', deleted_at: null }));
    expect(r.status).toBe('deleted');
    const [log] = await db.execute<{ deleted_at: string | null }>(sql`SELECT deleted_at FROM logs WHERE id = ${l}`);
    expect(log.deleted_at).not.toBeNull(); // Kinder werden mitgelöscht
    expect((await push(anna, ch('logs', uuid(), { tree_id: t, type: 'mistel', date: '2026-01-01' })))[0].status).toBe('deleted');
  });

  it('gelöschte Fläche: Bäume verlieren nur die Zuordnung', async () => {
    const anna = await makeUser('anna');
    const m = uuid(), t = uuid();
    await push(anna, ch('meadows', m, { name: 'W', polygon: square }), ch('trees', t, { short_id: 'aaaaa', meadow_id: m }));
    await push(anna, ch('meadows', m, { deleted_at: '2026-03-01T00:00:00.000Z' }));
    const [row] = await db.execute<{ meadow_id: string | null; deleted_at: string | null }>(sql`SELECT meadow_id, deleted_at FROM trees WHERE id = ${t}`);
    expect(row).toEqual({ meadow_id: null, deleted_at: null });
  });
});

describe('Pull', () => {
  it('liefert nur Neues ab Cursor, eigene und freigegebene Daten', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    const m = uuid(), t = uuid();
    await push(anna, ch('meadows', m, { name: 'W', polygon: square, owner_info: 'Hof' }), ch('trees', t, { short_id: 'aaaaa', meadow_id: m }));
    await push(bernd, ch('trees', uuid(), { short_id: 'bbbbb' }));

    const a1 = await pull(anna.id, 0, null);
    expect(a1.changes.map((c) => c.table).sort()).toEqual(['meadows', 'trees']);
    expect(a1.changes.every((c) => c.row.role === 'owner')).toBe(true);
    const a2 = await pull(anna.id, a1.cursor, a1.access_hash);
    expect(a2.changes).toHaveLength(0);
    await push(anna, ch('trees', t, { label: '5' }));
    const a3 = await pull(anna.id, a1.cursor, a1.access_hash);
    expect(a3.changes).toHaveLength(1);
    expect(a3.changes[0].row.label).toBe('5');

    // Bernd sieht nichts von Anna, bis geteilt wird – dann Reset
    const b1 = await pull(bernd.id, 0, null);
    expect(b1.changes).toHaveLength(1);
    await share(anna, bernd, 'meadow', m, 'read');
    const b2 = await pull(bernd.id, b1.cursor, b1.access_hash);
    expect(b2.reset).toBe(true);
    const b3 = await pull(bernd.id, 0, null);
    const tree = b3.changes.find((c) => c.row.id === t)!;
    expect(tree.row.role).toBe('read');
    expect(b3.users[anna.id].username).toBe('anna');
  });

  it('Seitenweise mit limit und more', async () => {
    const anna = await makeUser('anna');
    for (let i = 0; i < 5; i++) await push(anna, ch('trees', uuid(), { short_id: `aaaa${'abcde'[i]}` }));
    const p1 = await pull(anna.id, 0, null, 3);
    expect(p1.changes).toHaveLength(3);
    expect(p1.more).toBe(true);
    const p2 = await pull(anna.id, p1.cursor, p1.access_hash, 3);
    expect(p2.changes).toHaveLength(2);
    expect(p2.more).toBe(false);
  });

  it('Einzelbaum-Freigabe: Fläche wird nicht verraten', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    const m = uuid(), t = uuid();
    await push(anna, ch('meadows', m, { name: 'Geheime Wiese', polygon: square }), ch('trees', t, { short_id: 'aaaaa', meadow_id: m }));
    await share(anna, bernd, 'tree', t, 'edit');
    const p = await pull(bernd.id, 0, null);
    expect(p.changes.find((c) => c.table === 'meadows')).toBeUndefined();
    expect(p.changes.find((c) => c.row.id === t)!.row.meadow_id).toBeNull();
  });

  it('eigene Sorten an geteilten Bäumen sind für Mitbearbeiter sichtbar', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    const t = uuid(), v = uuid();
    await push(anna, ch('varieties', v, { name: 'Roter vom Bach' }), ch('trees', t, { short_id: 'aaaaa' }), ch('grafts', uuid(), { tree_id: t, variety_id: v }));
    await share(anna, bernd, 'tree', t, 'read');
    const p = await pull(bernd.id, 0, null);
    expect(p.changes.find((c) => c.table === 'varieties')?.row.name).toBe('Roter vom Bach');
    // Fremde eigene Sorte darf Bernd nicht ändern
    expect((await push(bernd, ch('varieties', v, { name: 'X' })))[0].status).toBe('forbidden');
  });

  it('entzogene Freigabe ändert den access_hash', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    const t = uuid();
    await push(anna, ch('trees', t, { short_id: 'aaaaa' }));
    await share(anna, bernd, 'tree', t, 'edit');
    const p1 = await pull(bernd.id, 0, null);
    await db.execute(sql`DELETE FROM shares`);
    const p2 = await pull(bernd.id, p1.cursor, p1.access_hash);
    expect(p2.reset).toBe(true);
    const p3 = await pull(bernd.id, 0, null);
    expect(p3.changes).toHaveLength(0);
  });
});
