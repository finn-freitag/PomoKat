'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { formatDate, MONTHS, PHOTO_GROUPS, PHOTO_KINDS, photoKindLabel, type PhotoKind } from '@pomokat/shared';
import { Icon } from '@/components/Icon';
import { ReportButton } from '@/components/ReportButton';
import type { PhotoItem } from '@/lib/data/queries';
import type { ReportChannel } from '@/lib/reports';
import { deleteRecord, setTreeCover, updateRecord } from '../../../actions';

const src = (id: string) => `/api/v1/photos/${id}/file`;

type ReportInfo = { channel: ReportChannel | null; userId: string; owner: { id: string; name: string } };

export function PhotoTimeline({ photos, editable, isOwner, treeId, coverId, report }: { photos: PhotoItem[]; editable: boolean; isOwner: boolean; treeId: string; coverId: string | null; report: ReportInfo }) {
  const router = useRouter();
  const [kind, setKind] = useState<PhotoKind | null>(null);
  const [group, setGroup] = useState<(typeof PHOTO_GROUPS)[number]['value'] | null>(null);
  const groupDef = PHOTO_GROUPS.find((g) => g.value === group) ?? null;
  const [compare, setCompare] = useState<string[]>([]);
  const [open, setOpen] = useState<PhotoItem | null>(null);
  const [pending, start] = useTransition();
  const shown = photos.filter((p) => (kind ? p.kind === kind : !groupDef || groupDef.kinds.includes(p.kind)));
  // Bestimmungsfotos nach Fotoart gruppieren (Längsschnitt neben Längsschnitt), sonst nach Monat
  const byKind = group === 'bestimmung';
  const groupMap = new Map<string, PhotoItem[]>();
  for (const p of byKind ? PHOTO_KINDS.flatMap((k) => shown.filter((x) => x.kind === k.value)) : shown) {
    const k = byKind ? `kind:${p.kind}` : p.taken_at.slice(0, 7);
    groupMap.set(k, [...(groupMap.get(k) ?? []), p]);
  }
  const groups = [...groupMap.entries()];
  const count = (kinds: readonly string[]) => photos.filter((p) => kinds.includes(p.kind)).length;

  const lastAfter = photos.find((p) => p.kind === 'nachher');
  const newest = photos[0];

  function toggleCompare(id: string) {
    setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c.slice(-1), id]));
  }

  return (
    <div className="stack-lg">
      <div className="chips" role="group" aria-label="Fotogruppe">
        <button
          className="chip"
          aria-pressed={!group && !kind}
          onClick={() => {
            setGroup(null);
            setKind(null);
          }}>
          Alle ({photos.length})
        </button>
        {PHOTO_GROUPS.map((g) => (
          <button
            key={g.value}
            className="chip"
            aria-pressed={group === g.value}
            onClick={() => {
              setGroup(group === g.value ? null : g.value);
              setKind(null);
            }}>
            {g.label} ({count(g.kinds)})
          </button>
        ))}
      </div>
      {groupDef && groupDef.kinds.length > 1 ? (
        <div className="chips" role="group" aria-label="Fotoart">
          {PHOTO_KINDS.filter((k) => groupDef.kinds.includes(k.value)).map((k) => (
            <button key={k.value} className="chip" aria-pressed={kind === k.value} onClick={() => setKind(kind === k.value ? null : k.value)} title={k.hint}>
              {k.label} ({count([k.value])})
            </button>
          ))}
        </div>
      ) : null}
      <div className="row">
        <span className="muted small">Vergleich: zwei Fotos anklicken (Häkchen) oder</span>
        <button className="btn secondary compact" disabled={!lastAfter || !newest || lastAfter.id === newest.id} onClick={() => lastAfter && newest && setCompare([lastAfter.id, newest.id])}>
          <Icon name="compare" size={20} /> Letztes Nachher-Foto ↔ aktuelles Foto
        </button>
      </div>
      {compare.length === 2 ? (
        <div className="card stack">
          <div className="row-between">
            <h2 style={{ margin: 0 }}>Vergleich</h2>
            <button className="btn ghost compact" onClick={() => setCompare([])}>
              <Icon name="close" size={20} /> Schließen
            </button>
          </div>
          <div className="compare">
            {compare.map((id) => {
              const p = photos.find((x) => x.id === id)!;
              return (
                <figure key={id} style={{ margin: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src(id)} alt={photoKindLabel(p.kind)} />
                  <figcaption className="small muted">
                    {photoKindLabel(p.kind)} · {formatDate(p.taken_at)}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      ) : null}
      {!shown.length ? <p className="muted">Keine Fotos.</p> : null}
      {groups.map(([month, ps]) => (
        <section key={month} className="stack">
          <h2 style={{ margin: 0 }}>
            {month.startsWith('kind:') ? photoKindLabel(month.slice(5)) : `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`}
          </h2>
          <div className="photos">
            {ps.map((p) => (
              <div key={p.id} style={{ position: 'relative' }}>
                <button type="button" className={`photo ${compare.includes(p.id) ? 'sel' : ''}`} style={{ width: '100%' }} onClick={() => setOpen(p)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.has_file ? <img src={src(p.id)} alt={p.caption ?? photoKindLabel(p.kind)} loading="lazy" /> : <span className="small muted">Upload ausstehend</span>}
                  <span className="cap">
                    {photoKindLabel(p.kind)}
                    {p.caption ? ` · ${p.caption}` : ''}
                  </span>
                  {p.id === coverId ? <span className="badge-cover">Profilbild</span> : null}
                </button>
                <label style={{ position: 'absolute', top: 6, left: 6, background: 'rgba(255,255,255,.9)', borderRadius: 6, padding: 2, display: 'flex' }} title="Zum Vergleich auswählen">
                  <input type="checkbox" checked={compare.includes(p.id)} onChange={() => toggleCompare(p.id)} style={{ width: 22, height: 22 }} />
                </label>
              </div>
            ))}
          </div>
        </section>
      ))}
      {open ? (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(22,19,15,.8)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={() => setOpen(null)}>
          <div className="card stack" style={{ maxWidth: 900, width: '100%', maxHeight: '95vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(open.id)} alt={photoKindLabel(open.kind)} style={{ width: '100%', borderRadius: 8 }} />
            <span className="muted small">
              {formatDate(open.taken_at)}
              {open.user_name ? ` · ${open.user_name}` : ''}
            </span>
            {isOwner && open.has_file ? (
              <div className="row-between card soft" style={{ padding: 12 }}>
                <span className="small">
                  {open.id === coverId ? (
                    <b>Dieses Foto ist das Profilbild des Baums.</b>
                  ) : (
                    <>Das Profilbild erscheint oben auf der Infoseite hinter dem QR-Code (sofern der Baum öffentlich ist) – auch wenn die übrigen Fotos privat bleiben.</>
                  )}
                </span>
                <button
                  type="button"
                  className="btn secondary compact"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await setTreeCover(treeId, open.id === coverId ? null : open.id);
                      setOpen(null);
                      router.refresh();
                    })
                  }>
                  <Icon name="image-outline" size={20} /> {open.id === coverId ? 'Profilbild entfernen' : 'Als Profilbild verwenden'}
                </button>
              </div>
            ) : null}
            {editable ? <PhotoEdit photo={open} pending={pending} onSave={(f) => start(async () => { await updateRecord('photos', open.id, f); setOpen(null); router.refresh(); })} onDelete={() => { if (window.confirm('Foto löschen?')) start(async () => { await deleteRecord('photos', open.id); setOpen(null); router.refresh(); }); }} /> : null}
            {/* Fremd ist, was jemand anderes hochgeladen hat – auch am eigenen Baum */}
            {report.channel && (open.created_by ?? report.owner.id) !== report.userId ? (
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <ReportButton
                  channel={report.channel}
                  path={src(open.id)}
                  mailLabel={`Foto vom ${formatDate(open.taken_at)}`}
                  options={[
                    { type: 'photo', id: open.id, label: 'Dieses Foto' },
                    open.created_by && open.created_by !== report.owner.id
                      ? { type: 'user', id: open.created_by, label: open.user_name ?? 'Wer es hochgeladen hat' }
                      : { type: 'user', id: report.owner.id, label: report.owner.name },
                  ]}
                />
              </div>
            ) : null}
            <button className="btn secondary" onClick={() => setOpen(null)}>
              Schließen
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PhotoEdit({ photo, onSave, onDelete, pending }: { photo: PhotoItem; onSave: (f: Record<string, unknown>) => void; onDelete: () => void; pending: boolean }) {
  const [kind, setKind] = useState(photo.kind);
  const [caption, setCaption] = useState(photo.caption ?? '');
  return (
    <div className="stack">
      <div className="chips">
        {PHOTO_KINDS.map((k) => (
          <button key={k.value} type="button" className="chip" aria-pressed={kind === k.value} onClick={() => setKind(k.value)}>
            {k.label}
          </button>
        ))}
      </div>
      <input className="input" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Beschriftung" aria-label="Beschriftung" />
      <div className="row-between">
        <button type="button" className="btn danger" onClick={onDelete} disabled={pending}>
          <Icon name="delete-outline" /> Löschen
        </button>
        <button type="button" className="btn" disabled={pending} onClick={() => onSave({ kind, caption: caption.trim() || null })}>
          <Icon name="content-save" /> Speichern
        </button>
      </div>
    </div>
  );
}
