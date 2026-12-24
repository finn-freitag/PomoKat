import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { db, sqlClient } from '@/lib/db';
import { isPhotoPublic, publicMeadowByShortId, publicTreeByShortId, selfPickPlaces } from '@/lib/data/public';
import { layoutPlaque, parsePlaqueFields, plaqueLines, wrapFit, type Plaque, type PlaqueOptions } from '@/lib/plaques';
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

describe('Selbstpflück-Karte', () => {
  const pickable = async (visibility: Record<string, unknown> | null) => {
    const s = await setup(visibility);
    await db.execute(sql`UPDATE meadows SET self_pick = 1 WHERE id = ${s.m}`);
    return s;
  };

  it('zeigt öffentliche Pflückbäume, gruppiert nach Fläche, nie die Notizen', async () => {
    const { meadowSid } = await pickable({ listed: true, position: 'exact' });
    const places = await selfPickPlaces();
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ name: 'Mühlbachwiese', shortId: meadowSid });
    expect(places[0].trees[0].position).toEqual({ lat: 50.0005, lng: 7.0005, approx: false });
    expect(places[0].trees[0].grafts).toHaveLength(1);
    expect(JSON.stringify(places)).not.toMatch(/Schlüssel/);
  });

  it('ohne Pflück-Erlaubnis, privat, Hinweis oder Position verborgen: nicht auf der Karte', async () => {
    const { m } = await setup({ listed: true, position: 'exact' });
    expect(await selfPickPlaces()).toEqual([]);
    await db.execute(sql`UPDATE meadows SET self_pick = 1 WHERE id = ${m}`);
    expect(await selfPickPlaces()).toHaveLength(1);
    for (const v of [null, { listed: false }, { listed: true, selfPick: false }, { listed: true, position: 'hidden' }]) {
      await db.execute(sql`UPDATE meadows SET visibility = ${v ? JSON.stringify(v) : null}::jsonb WHERE id = ${m}`);
      expect(await selfPickPlaces(), JSON.stringify(v)).toEqual([]);
    }
  });

  it('Baum überschreibt die Fläche; ungefähre Position bleibt gerundet', async () => {
    const { m, t } = await setup({ listed: true, position: 'approx' });
    await db.execute(sql`UPDATE trees SET self_pick = 1 WHERE id = ${t}`);
    expect((await selfPickPlaces())[0].trees[0].position).toEqual({ lat: 50, lng: 7, approx: true });
    await db.execute(sql`UPDATE meadows SET self_pick = 1 WHERE id = ${m}`);
    await db.execute(sql`UPDATE trees SET self_pick = 0 WHERE id = ${t}`);
    expect(await selfPickPlaces()).toEqual([]);
  });

  it('private Fläche mit öffentlichem Baum: Name und Kurz-ID der Fläche bleiben verborgen', async () => {
    const { t } = await pickable(null);
    await db.execute(sql`UPDATE trees SET visibility = '{"listed": true, "position": "exact"}'::jsonb WHERE id = ${t}`);
    const places = await selfPickPlaces();
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ key: t, name: null, shortId: null });
  });

  it('abgegangene und gelöschte Bäume sowie gesperrte Konten fehlen', async () => {
    const { anna, t } = await pickable({ listed: true, position: 'exact' });
    await db.execute(sql`UPDATE trees SET tree_status = 'gefaellt' WHERE id = ${t}`);
    expect(await selfPickPlaces()).toEqual([]);
    await db.execute(sql`UPDATE trees SET tree_status = 'lebend' WHERE id = ${t}`);
    await db.execute(sql`UPDATE users SET disabled_at = now() WHERE id = ${anna.id}`);
    expect(await selfPickPlaces()).toEqual([]);
    await db.execute(sql`UPDATE users SET disabled_at = NULL WHERE id = ${anna.id}`);
    expect(await selfPickPlaces()).toHaveLength(1);
    await db.execute(sql`UPDATE trees SET deleted_at = '2026-06-01' WHERE id = ${t}`);
    expect(await selfPickPlaces()).toEqual([]);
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
  const o = { baseUrl: 'https://pk.example', title: 'PomoKat', layout: 'sheet' } as const;
  const text = (p: Plaque, opts: PlaqueOptions = o) => plaqueLines(p, opts).lines.map((l) => `${l.field}:${l.text}`);
  const tree: Plaque = { kind: 'tree', shortId: 'abcde', headline: 'Boskoop', label: '3', meadow: 'Mühlbach', species: 'Apfel', plantingYear: 1950, plantingEstimated: true, sponsor: 'Familie Müller', ripeningMonth: 10 };
  it('Baum: Sorte groß, Nummer und Fläche klein, Kurz-URL', () => {
    expect(text(tree)).toEqual(['title:PomoKat', 'hint:Mehr zum Baum:', 'hint:QR-Code scannen', 'species:Apfel', 'headline:Boskoop', 'label:Baum 3', 'meadow:Mühlbach', 'url:pk.example/b/abcde']);
  });
  it('Baum ohne Sorte: „Baum <Nummer>“ groß, ohne Doppelung', () => {
    const t = text({ ...tree, headline: null });
    expect(t).toContain('headline:Baum 3');
    expect(t).not.toContain('label:Baum 3');
  });
  it('Feldauswahl: ohne QR kein Scan-Hinweis, Zusatzangaben und eigener Text', () => {
    const fields = parsePlaqueFields('headline,hint,ripening,planted,sponsor,note,shortId');
    expect(plaqueLines(tree, { ...o, fields, note: 'OGV Musterdorf' })).toEqual({
      qr: false,
      lines: [
        { field: 'headline', role: 'headline', text: 'Boskoop' },
        { field: 'ripening', role: 'detail', text: 'Reife: Oktober' },
        { field: 'planted', role: 'detail', text: 'Gepflanzt ca. 1950' },
        { field: 'sponsor', role: 'detail', text: 'Pate: Familie Müller' },
        { field: 'note', role: 'note', text: 'OGV Musterdorf' },
        { field: 'shortId', role: 'id', text: 'ID abcde' },
      ],
    });
  });
  it('alter Parameter label=0 blendet Nummer und Fläche aus', () => {
    const f = parsePlaqueFields(null, '0');
    expect(f).toContain('qr');
    expect(f).not.toContain('label');
    expect(f).not.toContain('meadow');
  });
  it('Wiese: Name groß, Statistik, URL /w/', () => {
    const t = text({ kind: 'meadow', shortId: 'xyz234', headline: 'Mühlbachwiese', label: null, meadow: null, treeCount: 42, varietyCount: 1 });
    expect(t).toContain('headline:Mühlbachwiese');
    expect(t).toContain('stats:42 Bäume · 1 Sorte');
    expect(t).toContain('url:pk.example/w/xyz234');
  });
  it('Layout: ohne QR-Code breiter, zentriert und größere Hauptzeile', () => {
    const measure = (s: string, size: number) => s.length * size * 0.6;
    const withQr = layoutPlaque(tree, o, measure);
    const noQr = layoutPlaque(tree, { ...o, fields: parsePlaqueFields('headline,label') }, measure);
    const head = (l: typeof withQr) => l.texts.find((t) => t.text.startsWith('Boskoop'))!;
    expect(withQr.qr).not.toBeNull();
    expect(noQr.qr).toBeNull();
    expect(head(noQr).align).toBe('center');
    expect(head(noQr).size).toBeGreaterThan(head(withQr).size);
    // alles bleibt innerhalb der Plakette
    for (const t of [...withQr.texts, ...noQr.texts]) expect(t.y).toBeLessThan(55 - 3);
  });
  it('viele Angaben: Schrift wird kleiner, passt aber noch', () => {
    const measure = (s: string, size: number) => s.length * size * 0.6;
    const all = layoutPlaque(tree, { ...o, fields: parsePlaqueFields('qr,title,hint,species,headline,label,meadow,ripening,planted,sponsor,note,shortId,url'), note: 'Gepflegt vom Obst- und Gartenbauverein' }, measure);
    const last = all.texts[all.texts.length - 1];
    expect(last.y).toBeLessThanOrEqual(55 - 4 + 0.01);
    const ys = all.texts.map((t) => t.y).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThan(ys[i - 1]);
  });
  it('lange Sortennamen werden umbrochen statt winzig gesetzt', () => {
    const measure = (s: string, size: number) => s.length * size * 0.6;
    const r = wrapFit('Rheinischer Bohnapfel', 96, 60, 22, 8, measure);
    expect(r.lines).toEqual(['Rheinischer', 'Bohnapfel']);
    expect(r.size).toBeGreaterThan(12);
  });
});
