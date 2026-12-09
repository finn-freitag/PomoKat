import 'server-only';

import fs from 'node:fs/promises';
import path from 'node:path';

import { AwsClient } from 'aws4fetch';

import { env } from './env';

/**
 * Ablage der Fotodateien: standardmäßig im Volume (UPLOAD_DIR, z. B.
 * /data/uploads), optional in einem S3-kompatiblen Speicher (S3_*).
 */

let s3: AwsClient | null = null;
function s3Client() {
  if (!env.s3) return null;
  s3 ??= new AwsClient({ accessKeyId: env.s3.accessKeyId, secretAccessKey: env.s3.secretAccessKey, region: env.s3.region, service: 's3' });
  return s3;
}
const s3Url = (key: string) => `${env.s3!.endpoint}/${env.s3!.bucket}/${key}`;

function localPath(key: string) {
  if (!/^[a-f0-9-]+\/(avatar-)?[a-f0-9-]+\.(jpg|png|webp|heic)$/.test(key)) throw new Error('Ungültiger Dateischlüssel');
  return path.join(env.uploadDir, key);
}

export const ALLOWED_MIME: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };

export function photoKey(ownerId: string, photoId: string, mime: string) {
  return `${ownerId}/${photoId}.${ALLOWED_MIME[mime] ?? 'jpg'}`;
}

/** Profilbild: neuer Schlüssel bei jedem Upload, damit Browser-Caches nicht stören. */
export function avatarKey(userId: string, version: string, mime: string) {
  return `${userId}/avatar-${version}.${ALLOWED_MIME[mime] ?? 'jpg'}`;
}

export const mimeFromKey = (key: string) => Object.entries(ALLOWED_MIME).find(([, ext]) => key.endsWith(`.${ext}`))?.[0] ?? 'image/jpeg';

export async function savePhotoFile(key: string, data: Uint8Array, mime: string) {
  const c = s3Client();
  if (c) {
    const res = await c.fetch(s3Url(key), { method: 'PUT', body: Buffer.from(data), headers: { 'Content-Type': mime } });
    if (!res.ok) throw new Error(`S3-Upload fehlgeschlagen (${res.status})`);
    return;
  }
  const p = localPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, data);
}

export async function readPhotoFile(key: string): Promise<Uint8Array | null> {
  const c = s3Client();
  if (c) {
    const res = await c.fetch(s3Url(key));
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  }
  try {
    return new Uint8Array(await fs.readFile(localPath(key)));
  } catch {
    return null;
  }
}

export async function deletePhotoFile(key: string) {
  const c = s3Client();
  if (c) {
    await c.fetch(s3Url(key), { method: 'DELETE' });
    return;
  }
  await fs.rm(localPath(key), { force: true });
}

/** Erkennt das Bildformat an den ersten Bytes (Content-Type vom Client ist nicht vertrauenswürdig). */
export function sniffImage(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'image/heic';
  return null;
}
