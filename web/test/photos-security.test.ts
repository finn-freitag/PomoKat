import fs from 'node:fs/promises';
import path from 'node:path';

import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET, PUT } from '@/app/api/v1/photos/[id]/file/route';
import { readBodyLimited } from '@/lib/api';
import { createAppSession } from '@/lib/auth/sessions';
import { db, sqlClient } from '@/lib/db';
import { purgeDeletedPhotoFiles, stripStoredPhotoMetadata } from '@/lib/data/photoCleanup';
import { env } from '@/lib/env';
import { readPhotoFile, savePhotoFile, sniffImage, stripMetadata } from '@/lib/storage';
import { ch, makeUser, push, resetDb, uuid } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

/** JPEG (40 × 20 px) mit GPS-Koordinaten, Kameramodell und Orientierung 6 (90° gedreht). */
async function jpegWithGps() {
  return new Uint8Array(
    await sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33' } })
      .jpeg()
      .withExif({
        IFD0: { Make: 'Spionage', Model: 'Kamera 3000' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '50/1 44/1 1234/100', GPSLongitudeRef: 'E', GPSLongitude: '7/1 5/1 4321/100' },
      })
      .withMetadata({ orientation: 6 })
      .toBuffer(),
  );
}

/** APP1-Segment mit "Exif\0\0" vorhanden? */
const hasExif = (b: Uint8Array) => Buffer.from(b).includes(Buffer.from('Exif\0\0', 'binary'));
const hasText = (b: Uint8Array, t: string) => Buffer.from(b).includes(Buffer.from(t));

async function treeWithPhoto() {
  const anna = await makeUser('anna');
  const t = uuid(), p = uuid();
  await push(anna, ch('trees', t, { short_id: 'aaaaa', lat: 50, lng: 7 }), ch('photos', p, { tree_id: t, kind: 'allgemein', taken_at: '2026-01-01T00:00:00.000Z' }));
  const s = await createAppSession({ userId: anna.id, deviceName: 'Test' });
  return { anna, t, p, auth: { Authorization: `Bearer ${s.access_token}` } };
}

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe('Metadaten in Fotos (EXIF/GPS)', () => {
  it('Testbild enthält wirklich GPS-EXIF', async () => {
    const src = await jpegWithGps();
    expect(hasExif(src)).toBe(true);
    const m = await sharp(src).metadata();
    expect(m.exif).toBeTruthy();
    expect(m.orientation).toBe(6);
    expect(hasText(src, 'Spionage')).toBe(true);
  });

  it('stripMetadata entfernt EXIF/GPS und wendet die Orientierung an', async () => {
    const r = (await stripMetadata(await jpegWithGps(), 'image/jpeg'))!;
    expect(r.mime).toBe('image/jpeg');
    expect(hasExif(r.bytes)).toBe(false);
    expect(hasText(r.bytes, 'Spionage')).toBe(false);
    const m = await sharp(r.bytes).metadata();
    expect(m.exif).toBeUndefined();
    // Orientierung 6 → Pixel gedreht, Bild jetzt hochkant
    expect([m.width, m.height]).toEqual([20, 40]);
    expect(m.orientation ?? 1).toBe(1);
  });

  it('Upload per API speichert und liefert das Foto ohne EXIF aus', async () => {
    const { p, auth } = await treeWithPhoto();
    const res = await PUT(new Request(`http://localhost/api/v1/photos/${p}/file`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'image/jpeg' }, body: await jpegWithGps() }), ctx(p));
    expect(res.status).toBe(200);
    const [row] = await db.execute<{ file_key: string; file_mime: string }>(sql`SELECT file_key, file_mime FROM photos WHERE id = ${p}`);
    const stored = (await readPhotoFile(row.file_key))!;
    expect(hasExif(stored)).toBe(false);
    const get = await GET(new Request(`http://localhost/api/v1/photos/${p}/file`, { headers: auth }), ctx(p));
    expect(get.status).toBe(200);
    expect(get.headers.get('content-security-policy')).toContain("default-src 'none'");
    const served = new Uint8Array(await get.arrayBuffer());
    expect(hasExif(served)).toBe(false);
    expect(hasText(served, 'Kamera 3000')).toBe(false);
  });

  it('auch Multipart-Uploads werden bereinigt', async () => {
    const { p, auth } = await treeWithPhoto();
    const fd = new FormData();
    fd.append('file', new Blob([(await jpegWithGps()) as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }), 'a.jpg');
    const res = await PUT(new Request(`http://localhost/api/v1/photos/${p}/file`, { method: 'PUT', headers: auth, body: fd }), ctx(p));
    expect(res.status).toBe(200);
    const [row] = await db.execute<{ file_key: string }>(sql`SELECT file_key FROM photos WHERE id = ${p}`);
    expect(hasExif((await readPhotoFile(row.file_key))!)).toBe(false);
  });

  it('keine Bilddatei bzw. MP4 mit ftyp-Header wird abgewiesen', async () => {
    const { p, auth } = await treeWithPhoto();
    const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);
    expect(sniffImage(mp4)).toBeNull();
    const heic = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0]);
    expect(sniffImage(heic)).toBe('image/heic');
    const res = await PUT(new Request(`http://localhost/api/v1/photos/${p}/file`, { method: 'PUT', headers: auth, body: mp4 }), ctx(p));
    expect(res.status).toBe(415);
    // JPEG-Magic-Bytes, aber kaputter Inhalt
    const broken = await PUT(new Request(`http://localhost/api/v1/photos/${p}/file`, { method: 'PUT', headers: auth, body: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]) }), ctx(p));
    expect(broken.status).toBe(415);
  });
});

describe('Upload-Größenlimit ohne Content-Length (chunked)', () => {
  function chunkedRequest(chunks: number, size: number) {
    let n = 0;
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        pulled++;
        if (n++ >= chunks) return c.close();
        c.enqueue(new Uint8Array(size));
      },
    });
    const req = new Request('http://localhost/x', { method: 'PUT', body, duplex: 'half' } as RequestInit);
    return { req, pulled: () => pulled };
  }

  it('bricht ab, sobald das Limit überschritten ist, statt alles zu lesen', async () => {
    const { req, pulled } = chunkedRequest(1000, 64 * 1024); // 64 MB angeboten
    expect(req.headers.get('content-length')).toBeNull();
    expect(await readBodyLimited(req, 1024 * 1024)).toBeNull();
    expect(pulled()).toBeLessThan(40);
  });

  it('liest kleine Bodies vollständig', async () => {
    const { req } = chunkedRequest(3, 1000);
    expect((await readBodyLimited(req, 10_000))?.length).toBe(3000);
  });

  it('Foto-Upload über dem Limit → 413', async () => {
    const { p, auth } = await treeWithPhoto();
    const { req: inner } = chunkedRequest(Math.ceil((env.maxUploadMb * 1024 * 1024) / (256 * 1024)) + 2, 256 * 1024);
    const req = new Request(`http://localhost/api/v1/photos/${p}/file`, { method: 'PUT', headers: auth, body: inner.body, duplex: 'half' } as RequestInit);
    expect((await PUT(req, ctx(p))).status).toBe(413);
  });
});

describe('Aufräumen und Bereinigung gespeicherter Dateien', () => {
  it('Dateien gelöschter Fotos (auch per Sync/Baum-Löschung) werden entfernt', async () => {
    const { anna, t, p, auth } = await treeWithPhoto();
    await PUT(new Request(`http://localhost/api/v1/photos/${p}/file`, { method: 'PUT', headers: auth, body: await jpegWithGps() }), ctx(p));
    const [row] = await db.execute<{ file_key: string }>(sql`SELECT file_key FROM photos WHERE id = ${p}`);
    const file = path.join(env.uploadDir, row.file_key);
    await expect(fs.stat(file)).resolves.toBeTruthy();
    await push(anna, ch('trees', t, { deleted_at: '2026-02-01T00:00:00.000Z', updated_at: '2026-02-01T00:00:00.000Z' }));
    await purgeDeletedPhotoFiles();
    await expect(fs.stat(file)).rejects.toThrow();
    const [after] = await db.execute<{ file_key: string | null; deleted_at: string | null }>(sql`SELECT file_key, deleted_at FROM photos WHERE id = ${p}`);
    expect(after.deleted_at).toBeTruthy();
    expect(after.file_key).toBeNull();
  });

  it('einmalige Bereinigung entfernt EXIF aus bereits gespeicherten Fotos und Profilbildern', async () => {
    const { anna, p } = await treeWithPhoto();
    const src = await jpegWithGps();
    const key = `${anna.id}/${p}.jpg`;
    await savePhotoFile(key, src, 'image/jpeg');
    await db.execute(sql`UPDATE photos SET file_key = ${key}, file_mime = 'image/jpeg' WHERE id = ${p}`);
    const avatar = `${anna.id}/avatar-abcdef012345.jpg`;
    await savePhotoFile(avatar, src, 'image/jpeg');
    await db.execute(sql`UPDATE users SET avatar_key = ${avatar} WHERE id = ${anna.id}`);
    const stats = await stripStoredPhotoMetadata(() => {});
    expect(stats).toEqual({ cleaned: 2, skipped: 0, failed: 0 });
    expect(hasExif((await readPhotoFile(key))!)).toBe(false);
    expect(hasExif((await readPhotoFile(avatar))!)).toBe(false);
    // Zweiter Lauf: nichts mehr zu tun (kein erneutes Komprimieren)
    expect((await stripStoredPhotoMetadata(() => {})).cleaned).toBe(0);
  });
});
