'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { createPhoto, deleteRecord } from '@/app/app/actions';
import { Icon } from './Icon';

/** Fotos hochladen: Zeile anlegen, dann Datei übertragen. Mehrfachauswahl möglich. */
export function PhotoUpload({ treeId, kind, graftId, logId, label = 'Foto hochladen', compact }: { treeId: string; kind: string; graftId?: string | null; logId?: string | null; label?: string; compact?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList) {
    setError(null);
    let i = 0;
    for (const f of Array.from(files)) {
      i++;
      setBusy(`Lade ${i}/${files.length} …`);
      const taken = f.lastModified ? new Date(f.lastModified).toISOString() : undefined;
      const r = await createPhoto(treeId, { kind, graft_id: graftId ?? null, log_id: logId ?? null, taken_at: taken });
      if (!r.ok || !r.id) {
        setError(r.error ?? 'Fehler');
        break;
      }
      const res = await fetch(`/api/v1/photos/${r.id}/file`, { method: 'PUT', body: f, headers: { 'Content-Type': f.type || 'application/octet-stream' } });
      if (!res.ok) {
        const msg = ((await res.json().catch(() => ({}))) as { error?: string }).error;
        setError(msg ?? 'Upload fehlgeschlagen');
        await deleteRecord('photos', r.id);
        break;
      }
    }
    setBusy(null);
    if (input.current) input.current.value = '';
    router.refresh();
  }

  return (
    <span className="stack" style={{ gap: 4 }}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden onChange={(e) => e.target.files?.length && upload(e.target.files)} />
      <button type="button" className={`btn secondary ${compact ? 'compact' : ''}`} onClick={() => input.current?.click()} disabled={!!busy}>
        <Icon name="camera" size={compact ? 20 : 24} /> {busy ?? label}
      </button>
      {error ? <span className="error">{error}</span> : null}
    </span>
  );
}
