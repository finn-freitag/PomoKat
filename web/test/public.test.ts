import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { db, sqlClient } from '@/lib/db';
import { isPhotoPublic, publicMeadowByShortId, publicTreeByShortId } from '@/lib/data/public';
import { plaqueText, wrapFit } from '@/lib/plaques';
import { ch, makeUser, push, resetDb, share, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

const square = [
  { lat: 50, lng: 7 },
  { lat: 50, lng: 7.001 },
  { lat: 50.001, lng: 7.001 },
];

async function setup(visibility: Record<string, unknown> | null) {
  const anna = await makeUser('anna');
  const m = uuid(), t = uuid(), g = uuid(), p1 = uuid(), p2 = uuid();
  await push(
    anna,
    ch('meadows', m, { name: 'Mühlbachwiese', polygon: square, visibility, self_pick: 0, notes: 'Schlüssel unterm Stein' }),
    ch('trees', t, { short_id: 'abcde', meadow_id: m, label: '1', lat: 50.0005, lng: 7.0005 }),
    ch('grafts', g, { tree_id: t, variety_id: '00000000-0000-4000-a000-000000000008', status: 'gesichert', is_main: 1 }),
    ch('photos', p1, { tree_id: t, kind: 'allgemein', taken_at: '2026-05-01' }),
    ch('photos', p2, { tree_id: t, kind: 'allgemein', taken_at: '2026-05-02' }),
  );
  await db.execute(sql`UPDATE photos SET file_key = 'x' WHERE tree_id = ${t}`);
  const [{ short_id }] = await db.execute<{ short_id: string }>(sql`SELECT short_id FROM meadows WHERE id = ${m}`);
  return { anna, m, t, p1, p2, meadowSid: short_id };
}

describe('Wiesenseite', () => {
  it('Flächen bekommen beim Anlegen eine Kurz-ID, die nicht synchronisiert wird', async () => {
    const { meadowSid } = await setup(null);
    expect(meadowSid).toMatch(/^[23456789a-z]{6}$/);
  });

  it('private Fläche: keine Bäume, keine Notizen', async () => {
    const { meadowSid } = await setup(null);
    const d = (await publicMeadowByShortId(meadowSid, null))!;
    expect(d.meadow).toBeNull();
    expect(d.trees).toHaveLength(0);
  });

  it('öffentliche Fläche zeigt öffentliche Bäume und den öffentlichen Text, nie die Notizen', async () => {
    const { m, meadowSid } = await setup({ listed: true, position: 'exact' });
    await db.execute(sql`UPDATE meadows SET public_info = 'Pflege jeden 1. Samstag' WHERE id = ${m}`);
    const d = (await publicMeadowByShortId(meadowSid, null))!;
    expect(d.meadow?.name).toBe('Mühlbachwiese');
    expect(d.meadow?.public_info).toBe('Pflege jeden 1. Samstag');
    expect(d.trees).toHaveLength(1);
    expect(d.trees[0].grafts?.[0].status).toBe('gesichert');
    expect(JSON.stringify(d)).not.toMatch(/Schlüssel/);
  });

  it('Freigabe: geteilte Person sieht auch eine private Fläche', async () => {
    const { anna, m, meadowSid } = await setup(null);
    const bernd = await makeUser('bernd');
    await share(anna, bernd, 'meadow', m, 'read');
    const d = (await publicMeadowByShortId(meadowSid, bernd.id))!;
    expect(d.access).toBe(true);
    expect(d.meadow).not.toBeNull();
  });

  it('Baumseite verlinkt die Wiesenseite nur bei öffentlicher Fläche', async () => {
    const a = await setup({ listed: true });
    expect((await publicTreeByShortId('abcde', null))!.meadowShortId).toBe(a.meadowSid);
    await db.execute(sql`UPDATE meadows SET visibility = '{"listed": false}'::jsonb, server_seq = nextval('sync_seq') WHERE id = ${a.m}`);
    await db.execute(sql`UPDATE trees SET visibility = '{"listed": true}'::jsonb WHERE id = ${a.t}`);
    expect((await publicTreeByShortId('abcde', null))!.meadowShortId).toBeNull();
  });
});

describe('Profilbild des Baums', () => {
  it('ist öffentlich, sobald der Baum öffentlich ist – die übrigen Fotos nur mit Freigabe', async () => {
    const { t, p1, p2 } = await setup({ listed: true, photos: false });
    expect(await isPhotoPublic(p1)).toBe(false);
    await db.execute(sql`UPDATE trees SET cover_photo_id = ${p1} WHERE id = ${t}`);
    expect(await isPhotoPublic(p1)).toBe(true);
    expect(await isPhotoPublic(p2)).toBe(false);
    expect((await publicTreeByShortId('abcde', null))!.tree?.cover_photo_id).toBe(p1);
  });

  it('privater Baum: auch das Profilbild bleibt privat; gelöschtes Foto zählt nicht', async () => {
    const { t, p1 } = await setup(null);
    await db.execute(sql`UPDATE trees SET cover_photo_id = ${p1} WHERE id = ${t}`);
    expect(await isPhotoPublic(p1)).toBe(false);
    await db.execute(sql`UPDATE trees SET visibility = '{"listed": true}'::jsonb WHERE id = ${t}`);
    await db.execute(sql`UPDATE photos SET deleted_at = '2026-06-01' WHERE id = ${p1}`);
    expect((await publicTreeByShortId('abcde', null))!.tree?.cover_photo_id).toBeNull();
  });
});

describe('Plaketten', () => {
  const o = { baseUrl: 'https://pk.example', title: 'PomoKat', layout: 'sheet', showLabel: true } as const;
  it('Baum: Sorte groß, Nummer und Fläche klein, Kurz-URL', () => {
    const t = plaqueText({ kind: 'tree', shortId: 'abcde', headline: 'Boskoop', label: '3', meadow: 'Mühlbach' }, o);
    expect(t.headline).toBe('Boskoop');
    expect(t.small).toBe('Baum 3 · Mühlbach');
    expect(t.url).toBe('pk.example/b/abcde');
  });
  it('Baum ohne Sorte: „Baum <Nummer>“ groß, ohne Doppelung', () => {
    const t = plaqueText({ kind: 'tree', shortId: 'abcde', headline: null, label: '3', meadow: 'Mühlbach' }, o);
    expect(t.headline).toBe('Baum 3');
    expect(t.small).toBe('Mühlbach');
  });
  it('Wiese: Name groß, URL /w/', () => {
    const t = plaqueText({ kind: 'meadow', shortId: 'xyz234', headline: 'Mühlbachwiese', label: null, meadow: null }, o);
    expect(t.headline).toBe('Mühlbachwiese');
    expect(t.url).toBe('pk.example/w/xyz234');
  });
  it('lange Sortennamen werden umbrochen statt winzig gesetzt', () => {
    const measure = (s: string, size: number) => s.length * size * 0.6;
    const r = wrapFit('Rheinischer Bohnapfel', 96, 60, 22, 8, measure);
    expect(r.lines).toEqual(['Rheinischer', 'Bohnapfel']);
    expect(r.size).toBeGreaterThan(12);
  });
});
