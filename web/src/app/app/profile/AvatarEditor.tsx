'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { Icon } from '@/components/Icon';

const SIZE = 512;

/** Bild mittig quadratisch zuschneiden und auf 512 × 512 px verkleinern (spart Speicher und Datenvolumen). */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(SIZE, side);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht verarbeitet werden'))), 'image/jpeg', 0.88));
}

export function AvatarEditor({ initialUrl, initials }: { initialUrl: string | null; initials: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(f: File) {
    setBusy(true);
    setError(null);
    try {
      const blob = await toSquareJpeg(f);
      const res = await fetch('/api/v1/me/avatar', { method: 'PUT', body: blob, headers: { 'Content-Type': 'image/jpeg' } });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Upload fehlgeschlagen');
      setUrl(data.url ?? null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload fehlgeschlagen');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove() {
    setBusy(true);
    const res = await fetch('/api/v1/me/avatar', { method: 'DELETE' });
    setBusy(false);
    if (!res.ok) return setError('Entfernen fehlgeschlagen');
    setUrl(null);
    router.refresh();
  }

  return (
    <div className="card row" style={{ gap: 20 }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Dein Profilbild" className="avatar" width={96} height={96} style={{ width: 96, height: 96 }} />
      ) : (
        <span className="avatar avatar-initials" style={{ width: 96, height: 96, fontSize: 36 }} aria-hidden="true">
          {initials}
        </span>
      )}
      <div className="stack" style={{ flex: 1, minWidth: 200 }}>
        <h2 style={{ margin: 0 }}>Profilbild</h2>
        <span className="hint">Erscheint auf deiner Profilseite und auf den Infoseiten deiner Bäume und Flächen. Wird quadratisch zugeschnitten.</span>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <div className="row">
          <button type="button" className="btn secondary compact" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="camera" size={20} /> {busy ? 'Bitte warten …' : url ? 'Bild ändern' : 'Bild hochladen'}
          </button>
          {url ? (
            <button type="button" className="btn ghost compact" disabled={busy} onClick={remove}>
              <Icon name="delete-outline" size={20} /> Entfernen
            </button>
          ) : null}
        </div>
        {error ? <span className="error">{error}</span> : null}
      </div>
    </div>
  );
}
