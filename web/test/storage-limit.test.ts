import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PUT } from '@/app/api/v1/photos/[id]/file/route';
import { createAppSession } from '@/lib/auth/sessions';
import { storageUsed } from '@/lib/data/storageLimit';
import type { Actor } from '@/lib/data/mutate';
import { db, sqlClient } from '@/lib/db';
import { env } from '@/lib/env';
import { readPhotoFile } from '@/lib/storage';
import { ch, makeUser, push, resetDb, share, uuid } from './helpers';

const original = env.storageLimitBytes;
beforeEach(resetDb);
afterEach(() => {
  env.storageLimitBytes = original;
});
afterAll(() => sqlClient.end());

const image = (size = 60) => sharp({ create: { width: size, height: size, channels: 3, background: '#3a3' } }).jpeg().toBuffer();
const login = async (u: Actor) => ({ Authorization: `Bearer ${(await createAppSession({ userId: u.id, deviceName: 'Test' })).access_token}` });

async function setup(photoCount: number) {
  const anna = await makeUser('anna');
  const tree = uuid();
  const photos = Array.from({ length: photoCount }, () => uuid());
  await push(anna, ch('trees', tree, { short_id: 'aaaaa', lat: 50, lng: 7 }), ...photos.map((p) => ch('photos', p, { tree_id: tree, kind: 'allgemein', taken_at: '2026-01-01T00:00:00.000Z' })));
  return { anna, tree, photos, auth: await login(anna) };
}
const put = async (id: string, auth: Record<string, string>, size?: number) =>
  PUT(new Request(`http://localhost/api/v1/photos/${id}/file`, { method: 'PUT', headers: auth, body: new Uint8Array(await image(size)) }), { params: Promise.resolve({ id }) });
const fileKey = async (id: string) => (await db.execute<{ file_key: string | null }>(sql`SELECT file_key FROM photos WHERE id = ${id}`))[0].file_key;

describe('Speicherlimit je Konto', () => {
  it('Standard sind 2 GB; STORAGE_LIMIT_GB überschreibt, 0 = unbegrenzt, Unsinn = Standard', async () => {
    const GB = 1024 ** 3;
    const load = async (v: string) => {
      vi.resetModules();
      vi.stubEnv('STORAGE_LIMIT_GB', v);
      return (await import('@/lib/env')).env.storageLimitBytes;
    };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(await load('')).toBe(2 * GB);
      expect(await load('5')).toBe(5 * GB);
      expect(await load('0.5')).toBe(GB / 2);
      expect(await load('0,5')).toBe(GB / 2);
      expect(await load('0')).toBe(0);
      expect(await load('viel')).toBe(2 * GB);
      expect(await load('-1')).toBe(2 * GB);
    } finally {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    }
  });

  it('lehnt neue Fotos mit 507 ab, behält vorhandene und nimmt nach dem Löschen wieder an', async () => {
    const { anna, photos: [a, b], auth } = await setup(2);
    expect((await put(a, auth)).status).toBe(200);
    const used = await storageUsed(anna.id);
    expect(used).toBeGreaterThan(0);
    env.storageLimitBytes = Math.floor(used * 1.5); // Platz da, aber nicht für das zweite Foto

    const res = await put(b, auth);
    expect(res.status).toBe(507);
    expect(((await res.json()) as { error: string }).error).toContain('Speicher voll');
    expect(await fileKey(b)).toBeNull();
    expect(await readPhotoFile(`${anna.id}/${b}.jpg`)).toBeNull();
    expect(await readPhotoFile((await fileKey(a))!)).toBeTruthy();

    await push(anna, ch('photos', a, { deleted_at: '2026-02-01T00:00:00.000Z', updated_at: '2026-02-01T00:00:00.000Z' }));
    expect((await put(b, auth)).status).toBe(200);
  });

  it('ein Foto lässt sich bei vollem Speicher ersetzen, aber nicht durch ein zu großes', async () => {
    const { anna, photos: [a], auth } = await setup(1);
    expect((await put(a, auth)).status).toBe(200);
    const used = await storageUsed(anna.id);
    env.storageLimitBytes = used;
    expect((await put(a, auth)).status).toBe(200);
    expect((await put(a, auth, 1500)).status).toBe(507);
    // altes Bild unverändert
    expect((await readPhotoFile((await fileKey(a))!))!.length).toBe(used);
  });

  it('gleichzeitige Uploads überschreiten das Limit nicht', async () => {
    const { anna, photos, auth } = await setup(7);
    await put(photos[0], auth);
    const one = await storageUsed(anna.id);
    env.storageLimitBytes = one * 3;
    const codes = (await Promise.all(photos.slice(1).map((p) => put(p, auth)))).map((r) => r.status);
    expect(codes.filter((c) => c === 200)).toHaveLength(2);
    expect(codes.filter((c) => c === 507)).toHaveLength(4);
    expect(await storageUsed(anna.id)).toBe(one * 3);
  });

  it('Fotos zählen bei der Person, der der Baum gehört', async () => {
    const { anna, tree, photos: [a] } = await setup(1);
    const bernd = await makeUser('bernd');
    await share(anna, bernd, 'tree', tree, 'edit');
    const auth = await login(bernd);
    expect((await put(a, auth)).status).toBe(200);
    expect(await storageUsed(anna.id)).toBeGreaterThan(0);
    expect(await storageUsed(bernd.id)).toBe(0);
    env.storageLimitBytes = 1;
    const p = uuid();
    await push(bernd, ch('photos', p, { tree_id: tree, kind: 'allgemein', taken_at: '2026-01-01T00:00:00.000Z' }));
    const res = await put(p, auth);
    expect(res.status).toBe(507);
    expect(((await res.json()) as { error: string }).error).toContain('dem dieser Baum gehört');
  });

  it('0 = unbegrenzt', async () => {
    const { photos: [a], auth } = await setup(1);
    env.storageLimitBytes = 0;
    expect((await put(a, auth)).status).toBe(200);
  });
});
