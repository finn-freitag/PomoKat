import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { MAX_PUSH, PUSH_BATCH_SIZE } from '@pomokat/shared';
import { db, sqlClient } from '@/lib/db';
import { sameValue } from '@/lib/data/mutate';
import { cleanFields } from '@/lib/data/validate';
import { changedFields } from '@/lib/diff';
import { push as pushRequest, PushError } from '@/lib/sync/push';
import { ch, makeUser, push, resetDb, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

describe('Push-Limit', () => {
  it('Server und App nutzen dieselben Grenzen', async () => {
    expect(PUSH_BATCH_SIZE).toBeLessThanOrEqual(MAX_PUSH);
    const anna = await makeUser('anna');
    const many = Array.from({ length: MAX_PUSH + 1 }, () => ch('meadows', uuid(), { name: 'W' }));
    await expect(pushRequest(anna.id, { protocol: 1, changes: many })).rejects.toBeInstanceOf(PushError);
    const ok = await pushRequest(anna.id, { protocol: 1, changes: many.slice(0, PUSH_BATCH_SIZE) });
    expect(ok.results.every((r) => r.status === 'ok')).toBe(true);
  });
});

describe('Kinder vor ihrem Baum', () => {
  it('meldet „retry“ statt „invalid“ und nimmt die Änderung später an', async () => {
    const anna = await makeUser('anna');
    const t = uuid(), g = uuid();
    const [early] = await push(anna, ch('grafts', g, { tree_id: t, status: 'unbestimmt' }));
    expect(early.status).toBe('retry');
    expect(early.message).toBe('Baum unbekannt');
    await push(anna, ch('trees', t, { short_id: 'aaaaa' }));
    const [later] = await push(anna, ch('grafts', g, { tree_id: t, status: 'unbestimmt' }));
    expect(later.status).toBe('ok');
  });
});

describe('Unveränderte Felder (LWW pro Feld)', () => {
  it('ein veraltetes Vollformular überschreibt keine zwischenzeitliche Änderung', async () => {
    const anna = await makeUser('anna');
    const t = uuid(), l = uuid();
    await push(anna, ch('trees', t, { short_id: 'aaaaa' }), ch('logs', l, { tree_id: t, type: 'mistel', date: '2026-01-01', notes: 'alt' }));
    // Gerät A ändert die Notiz
    await push(anna, ch('logs', l, { notes: 'neu von A' }));
    // Web-Formular von Gerät B wurde mit dem alten Stand geöffnet, dort wird nur das Datum geändert.
    // Das Formular sendet nur die Differenz zum Ausgangsstand (changedFields) – nicht die alte Notiz.
    const formInitial = { type: 'mistel', date: '2026-01-01', notes: 'alt' };
    const formNow = { type: 'mistel', date: '2026-02-01', notes: 'alt' };
    await push(anna, ch('logs', l, changedFields(formInitial, formNow)));
    const [row] = await db.execute<{ notes: string; date: string }>(sql`SELECT notes, date FROM logs WHERE id = ${l}`);
    expect(row).toEqual({ notes: 'neu von A', date: '2026-02-01' });
  });

  it('Speichern ohne Änderung vergibt keine neue server_seq', async () => {
    const anna = await makeUser('anna');
    const m = uuid();
    const poly = [{ lat: 50, lng: 7 }, { lat: 50, lng: 7.001 }, { lat: 50.001, lng: 7.001 }];
    const [a] = await push(anna, ch('meadows', m, { name: 'W', polygon: poly, visibility: { listed: true }, self_pick: 1 }));
    const [b] = await push(anna, ch('meadows', m, { name: 'W', polygon: poly, visibility: { listed: true }, self_pick: 1 }));
    expect(b.status).toBe('ok');
    expect(b.server_seq).toBe(a.server_seq);
    const [c] = await push(anna, ch('meadows', m, { name: 'W2' }));
    expect(Number(c.server_seq)).toBeGreaterThan(Number(a.server_seq));
  });

  it('sameValue vergleicht Zahlen und JSON robust', () => {
    expect(sameValue('lat', 50.5, 50.5)).toBe(true);
    expect(sameValue('notes', null, undefined)).toBe(true);
    expect(sameValue('notes', 'a', 'b')).toBe(false);
    expect(sameValue('visibility', { b: 1, a: 2 }, { a: 2, b: 1 })).toBe(true);
    expect(sameValue('polygon', [{ lat: 1, lng: 2 }], [{ lat: 1, lng: 3 }])).toBe(false);
  });

  it('changedFields liefert nur die Differenz', () => {
    expect(changedFields({ a: 1, b: 'x', c: null, v: { k: 1 } }, { a: 1, b: 'y', c: null, v: { k: 1 } })).toEqual({ b: 'y' });
    expect(changedFields({ a: null }, { a: undefined })).toEqual({});
  });
});

describe('Datumsprüfung beim Server', () => {
  it('lehnt unmögliche Kalendertage ab', () => {
    expect(() => cleanFields('logs', { type: 'mistel', date: '2025-13-32' })).toThrow();
    expect(() => cleanFields('logs', { type: 'mistel', date: '2025-02-29' })).toThrow();
    expect(() => cleanFields('logs', { type: 'mistel', date: '2025-13' })).toThrow();
    expect(cleanFields('logs', { type: 'mistel', date: '2024-02-29' }).date).toBe('2024-02-29');
    expect(cleanFields('logs', { type: 'mistel', date: '2024' }).date).toBe('2024');
    expect(cleanFields('logs', { type: 'mistel', date: '2026-01-01T10:00:00.000Z', updated_at: '2026-01-01T10:00:00.000Z' }).date).toBe('2026-01-01T10:00:00.000Z');
  });
});
