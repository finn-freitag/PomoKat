import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { DELETE as unblockRoute } from '@/app/api/v1/blocks/[userId]/route';
import { GET as listRoute, POST as blockRoute } from '@/app/api/v1/blocks/route';
import { deleteAccountById } from '@/lib/accounts';
import { createAppSession } from '@/lib/auth/sessions';
import { blockUser, countSharesTo, listBlocks, unblockUser } from '@/lib/data/blocks';
import { backupFor } from '@/lib/data/export';
import { createShare, sharesGiven, sharesReceived, updateShare } from '@/lib/data/shares';
import { db, sqlClient } from '@/lib/db';
import { env } from '@/lib/env';
import { pull } from '@/lib/sync/pull';
import { ch, makeUser, push, resetDb, share, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

async function setup() {
  const [anna, bernd, carla] = [await makeUser('anna'), await makeUser('bernd'), await makeUser('carla')];
  const m = uuid(), t = uuid(), own = uuid();
  await push(anna, ch('meadows', m, { name: 'Annas Wiese', polygon: [] }), ch('trees', t, { short_id: 'abcde', meadow_id: m }));
  await push(bernd, ch('meadows', own, { name: 'Bernds Wiese', polygon: [] }));
  await share(anna, bernd, 'meadow', m, 'edit');
  await share(anna, bernd, 'tree', t, 'read');
  await share(bernd, anna, 'meadow', own, 'read');
  return { anna, bernd, carla, m, t, own };
}

describe('Personen blockieren', () => {
  it('entfernt alle Freigaben der Person an mich, eigene bleiben', async () => {
    const { anna, bernd } = await setup();
    expect(await countSharesTo(db, bernd.id, anna.id)).toBe(1);
    expect(await blockUser(bernd.id, anna.id)).toEqual({ ok: true, removed_shares: 2, own_shares: 1 });
    expect(await sharesReceived(bernd.id)).toHaveLength(0);
    expect(await sharesGiven(bernd.id)).toHaveLength(1);
    expect((await listBlocks(bernd.id)).map((b) => b.username)).toEqual(['anna']);
    expect(await listBlocks(anna.id)).toEqual([]);
    // Erneut blockieren ist unschädlich, auch ohne verbliebene Freigabe
    await db.execute(sql`DELETE FROM shares`);
    expect(await blockUser(bernd.id, 'anna')).toEqual({ ok: true, removed_shares: 0, own_shares: 0 });
    expect(await listBlocks(bernd.id)).toHaveLength(1);
  });

  it('neue Freigaben scheitern mit neutraler Meldung, andere Personen sind nicht betroffen', async () => {
    const { anna, bernd, m, own } = await setup();
    await blockUser(bernd.id, anna.id);
    const r = await createShare(anna.id, 'meadow', m, 'bernd', 'read');
    expect(r).toEqual({ ok: false, error: 'Eine Freigabe an dieses Konto ist nicht möglich.' });
    expect(await createShare(anna.id, 'meadow', m, 'carla', 'read')).toMatchObject({ ok: true });
    // Bernd kann Anna weiterhin etwas freigeben
    expect(await createShare(bernd.id, 'meadow', own, 'anna', 'edit')).toMatchObject({ ok: true });
  });

  it('Aufheben erlaubt neue Freigaben, stellt alte aber nicht wieder her', async () => {
    const { anna, bernd, m } = await setup();
    await blockUser(bernd.id, anna.id);
    expect(await unblockUser(anna.id, bernd.id)).toBe(false);
    expect(await unblockUser(bernd.id, anna.id)).toBe(true);
    expect(await sharesReceived(bernd.id)).toHaveLength(0);
    expect(await createShare(anna.id, 'meadow', m, 'bernd', 'read')).toMatchObject({ ok: true });
  });

  it('Rolle ändern belebt eine entfernte Freigabe nicht wieder', async () => {
    const { anna, bernd } = await setup();
    const ids = (await sharesReceived(bernd.id)).map((s) => s.id);
    await blockUser(bernd.id, anna.id);
    for (const id of ids) expect(await updateShare(anna.id, id, 'edit')).toBe(false);
    expect(await sharesReceived(bernd.id)).toHaveLength(0);
  });

  it('gleichzeitiges Freigeben und Blockieren lässt nie eine Freigabe übrig', async () => {
    const { anna, bernd, m, t } = await setup();
    for (let i = 0; i < 15; i++) {
      await unblockUser(bernd.id, anna.id);
      await createShare(anna.id, 'meadow', m, 'bernd', 'read');
      const [given] = (await sharesGiven(anna.id)).map((s) => s.id);
      await Promise.all([
        createShare(anna.id, 'tree', t, 'bernd', 'edit'),
        updateShare(anna.id, given, 'edit'),
        blockUser(bernd.id, anna.id),
        createShare(anna.id, 'meadow', m, 'bernd', 'edit'),
      ]);
      expect(await sharesReceived(bernd.id)).toHaveLength(0);
    }
  });

  it('sich selbst, unbekannte und nicht sichtbare Personen nicht', async () => {
    const { anna, bernd, carla } = await setup();
    expect(await blockUser(anna.id, anna.id)).toMatchObject({ ok: false, status: 400 });
    expect(await blockUser(anna.id, null)).toMatchObject({ ok: false, status: 400 });
    const unknown = await blockUser(carla.id, 'gibtsnicht');
    expect(unknown).toMatchObject({ ok: false, status: 404 });
    expect(await blockUser(carla.id, bernd.id)).toEqual(unknown);
    await expect(db.execute(sql`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${anna.id}, ${anna.id})`)).rejects.toThrow();
  });

  it('die App bekommt es wie beim Verlassen mit: Neuabgleich ohne die fremden Daten', async () => {
    const { anna, bernd, own } = await setup();
    const before = await pull(bernd.id, 0, null);
    expect(before.changes.filter((c) => c.row.owner_id === anna.id).length).toBeGreaterThan(0);
    await blockUser(bernd.id, anna.id);
    const reset = await pull(bernd.id, before.cursor, before.access_hash);
    expect(reset.reset).toBe(true);
    const after = await pull(bernd.id, 0, reset.access_hash);
    expect(after.changes.filter((c) => c.table !== 'varieties').map((c) => c.row.id)).toEqual([own]);
  });

  it('Kontolöschung entfernt Blockierungen in beide Richtungen, die Datenauskunft nennt nur die eigenen', async () => {
    const { anna, bernd } = await setup();
    await blockUser(bernd.id, anna.id);
    expect((await backupFor(bernd.id, true)).blocked_users).toMatchObject([{ username: 'anna' }]);
    expect((await backupFor(anna.id, true)).blocked_users).toEqual([]);
    expect(await backupFor(bernd.id, false)).not.toHaveProperty('blocked_users');
    await deleteAccountById(anna.id);
    expect(await db.execute(sql`SELECT 1 FROM user_blocks`)).toHaveLength(0);
  });
});

describe('/api/v1/blocks', () => {
  it('Liste, Blockieren und Aufheben nur für das eigene Konto', async () => {
    const { anna, bernd } = await setup();
    const { access_token: accessToken } = await createAppSession({ userId: bernd.id, deviceName: 'Test', userAgent: null, ip: null });
    const req = (method: string, body?: unknown, auth = true) =>
      new Request('http://localhost:3000/api/v1/blocks', { method, headers: auth ? { authorization: `Bearer ${accessToken}` } : {}, ...(body ? { body: JSON.stringify(body) } : {}) });
    const ctx = (userId: string) => ({ params: Promise.resolve({ userId }) });
    const post = await blockRoute(req('POST', { user: anna.id }), undefined);
    expect(await post.json()).toEqual({ ok: true, removed_shares: 2, own_shares: 1 });
    expect(await (await listRoute(req('GET'), undefined)).json()).toMatchObject({ blocks: [{ user_id: anna.id, username: 'anna', display_name: 'ANNA' }] });
    expect((await unblockRoute(req('DELETE'), ctx(anna.id))).status).toBe(200);
    expect((await unblockRoute(req('DELETE'), ctx(anna.id))).status).toBe(404);
    expect((await blockRoute(req('POST'), undefined)).status).toBe(400);
  });
});

describe('Migration 0008_user_blocks', () => {
  it('läuft auf einer bestehenden Datenbank (Stand 0007) und lässt Daten unverändert', async () => {
    const name = 'pomokat_test_migration';
    const url = new URL(env.databaseUrl);
    url.pathname = `/${name}`;
    const folder = path.join(process.cwd(), 'drizzle');
    const old = fs.mkdtempSync(path.join(os.tmpdir(), 'pomokat-migration-'));
    await sqlClient.unsafe(`DROP DATABASE IF EXISTS ${name}`);
    await sqlClient.unsafe(`CREATE DATABASE ${name}`);
    const client = postgres(url.toString(), { max: 1, onnotice: () => {} });
    try {
      const journal = JSON.parse(fs.readFileSync(path.join(folder, 'meta/_journal.json'), 'utf8')) as { entries: { idx: number; tag: string; when: number }[] };
      const upTo7 = journal.entries.filter((e) => e.idx <= 7);
      expect(upTo7).toHaveLength(8);
      expect(journal.entries[8].when).toBeGreaterThan(upTo7[7].when);
      fs.mkdirSync(path.join(old, 'meta'));
      fs.writeFileSync(path.join(old, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: upTo7 }));
      for (const e of upTo7) fs.copyFileSync(path.join(folder, `${e.tag}.sql`), path.join(old, `${e.tag}.sql`));
      const d = drizzle(client);
      await migrate(d, { migrationsFolder: old });
      const [a, b] = [uuid(), uuid()];
      for (const id of [a, b]) await client`INSERT INTO users (id, email, username, display_name, password_hash) VALUES (${id}, ${`${id}@example.test`}, ${id.slice(0, 8)}, 'X', 'x')`;
      await client`INSERT INTO shares (owner_id, target_user_id, scope, scope_id, role) VALUES (${a}, ${b}, 'meadow', ${uuid()}, 'read')`;
      expect(await client`SELECT to_regclass('user_blocks') AS t`).toMatchObject([{ t: null }]);
      await migrate(d, { migrationsFolder: folder });
      expect(await client`SELECT count(*)::int AS n FROM shares`).toMatchObject([{ n: 1 }]);
      await client`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${b}, ${a})`;
      await expect(client`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${b}, ${a})`.execute()).rejects.toThrow(/duplicate key/);
      await expect(client`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${a}, ${a})`.execute()).rejects.toThrow(/user_blocks_not_self/);
      await client`DELETE FROM users WHERE id = ${a}`;
      expect(await client`SELECT 1 FROM user_blocks`).toHaveLength(0);
    } finally {
      await client.end();
      await sqlClient.unsafe(`DROP DATABASE IF EXISTS ${name}`);
      fs.rmSync(old, { recursive: true, force: true });
    }
  });
});
