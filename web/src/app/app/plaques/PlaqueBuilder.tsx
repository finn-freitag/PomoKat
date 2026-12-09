'use client';

import { useEffect, useMemo, useState } from 'react';

import type { DeterminationStatus } from '@pomokat/shared';
import { Chips } from '@/components/edit';
import { Icon } from '@/components/Icon';

type T = { id: string; label: string | null; short_id: string; meadow_id: string | null; meadow_name: string | null; varieties: string | null; worst_status: DeterminationStatus | null };
type M = { id: string; name: string; tree_count: number; short_id: string | null };
type Field = 'qr' | 'title' | 'hint' | 'species' | 'headline' | 'label' | 'meadow' | 'ripening' | 'planted' | 'sponsor' | 'stats' | 'note' | 'shortId' | 'url';

/** Was auf die Plakette kann – Reihenfolge wie auf der Plakette. */
const FIELDS: { value: Field; label: string; kinds: ('trees' | 'meadows')[]; needsQr?: boolean; meadowLabel?: string }[] = [
  { value: 'qr', label: 'QR-Code', kinds: ['trees', 'meadows'] },
  { value: 'title', label: 'Titel', kinds: ['trees', 'meadows'] },
  { value: 'hint', label: 'Hinweis „QR-Code scannen“', kinds: ['trees', 'meadows'], needsQr: true },
  { value: 'species', label: 'Obstart', meadowLabel: 'Zeile „Streuobstwiese“', kinds: ['trees', 'meadows'] },
  { value: 'headline', label: 'Sorte (groß)', meadowLabel: 'Name der Fläche (groß)', kinds: ['trees', 'meadows'] },
  { value: 'label', label: 'Baumnummer', kinds: ['trees'] },
  { value: 'meadow', label: 'Fläche', kinds: ['trees'] },
  { value: 'ripening', label: 'Reifezeit', kinds: ['trees'] },
  { value: 'planted', label: 'Pflanzjahr', kinds: ['trees'] },
  { value: 'sponsor', label: 'Pate / Patenschaft', kinds: ['trees'] },
  { value: 'stats', label: 'Anzahl Bäume und Sorten', kinds: ['meadows'] },
  { value: 'note', label: 'Eigener Text', kinds: ['trees', 'meadows'] },
  { value: 'shortId', label: 'Kurz-ID', kinds: ['trees', 'meadows'] },
  { value: 'url', label: 'Web-Adresse', kinds: ['trees', 'meadows'] },
];
const DEFAULT_FIELDS: Field[] = ['qr', 'title', 'hint', 'species', 'headline', 'label', 'meadow', 'stats', 'url'];
const STORE_KEY = 'pomokat.plaque-fields';

function loadFields(): Set<Field> {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const list = JSON.parse(raw) as unknown;
      if (Array.isArray(list)) return new Set(list.filter((f): f is Field => FIELDS.some((d) => d.value === f)));
    }
  } catch {
    /* ohne Speicher: Standard */
  }
  return new Set(DEFAULT_FIELDS);
}

export function PlaqueBuilder({ trees, meadows, initialMeadow, instanceName }: { trees: T[]; meadows: M[]; initialMeadow: string | null; instanceName: string }) {
  const [kind, setKind] = useState<'trees' | 'meadows'>('trees');
  const [meadow, setMeadow] = useState<string | null>(initialMeadow);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [selM, setSelM] = useState<Set<string>>(new Set(initialMeadow ? [initialMeadow] : []));
  const [layout, setLayout] = useState<'sheet' | 'single'>('sheet');
  const [fields, setFields] = useState<Set<Field>>(() => new Set(DEFAULT_FIELDS));
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  // Vorschau erst nach einer kurzen Tipp-Pause neu laden
  const [texts, setTexts] = useState({ title: '', note: '' });
  useEffect(() => {
    const id = setTimeout(() => setTexts({ title, note }), 400);
    return () => clearTimeout(id);
  }, [title, note]);
  // Zuletzt gewählte Felder nach dem Laden übernehmen (nicht beim Server-Rendern verfügbar)
  useEffect(() => {
    const id = setTimeout(() => setFields(loadFields()), 0);
    return () => clearTimeout(id);
  }, []);
  function toggleField(f: Field) {
    const n = new Set(fields);
    if (n.has(f)) n.delete(f);
    else n.add(f);
    setFields(n);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify([...n]));
    } catch {
      /* egal */
    }
  }
  const shown = useMemo(() => trees.filter((t) => !meadow || t.meadow_id === meadow), [trees, meadow]);
  const ids = [...sel].filter((id) => trees.some((t) => t.id === id));
  const mids = [...selM].filter((id) => meadows.some((m) => m.id === id));
  const count = kind === 'trees' ? ids.length : mids.length;
  const query = (format: string, list: string[] = kind === 'trees' ? ids : mids, t = { title, note }) => {
    const q = new URLSearchParams({ [kind === 'trees' ? 'ids' : 'meadows']: list.join(','), format, layout, show: FIELDS.filter((f) => fields.has(f.value)).map((f) => f.value).join(',') });
    if (fields.has('title') && t.title.trim()) q.set('title', t.title.trim());
    if (fields.has('note') && t.note.trim()) q.set('note', t.note.trim());
    return `/api/v1/plaques?${q}`;
  };
  const previewId = kind === 'trees' ? ids[0] : mids[0];

  function toggle(set: Set<string>, setter: (s: Set<string>) => void, id: string) {
    const n = new Set(set);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setter(n);
  }

  return (
    <div className="stack-lg">
      <Chips
        options={[
          { value: 'trees', label: `Baum-Plaketten` },
          { value: 'meadows', label: `Flächen-Plaketten` },
        ]}
        value={kind}
        onChange={(v) => v && setKind(v as 'trees' | 'meadows')}
      />
      <div className="card stack">
        <div className="row">
          <span className="label">Layout:</span>
          <Chips
            options={[
              { value: 'sheet', label: 'Bogen A4 (10 je Seite)' },
              { value: 'single', label: 'Einzeln (eine Plakette je Seite)' },
            ]}
            value={layout}
            onChange={(v) => v && setLayout(v as 'sheet' | 'single')}
          />
        </div>
        <div className="stack" style={{ gap: 4 }}>
          <span className="label">Auf der Plakette:</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', columnGap: 16 }}>
            {FIELDS.filter((f) => f.kinds.includes(kind)).map((f) => {
              const disabled = f.needsQr && !fields.has('qr');
              return (
                <label key={f.value} className="check" style={{ fontWeight: 400, opacity: disabled ? 0.5 : 1 }}>
                  <input type="checkbox" checked={fields.has(f.value) && !disabled} disabled={disabled} onChange={() => toggleField(f.value)} />
                  <span>{kind === 'meadows' && f.meadowLabel ? f.meadowLabel : f.label}</span>
                </label>
              );
            })}
          </div>
          {fields.has('title') || fields.has('note') ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12, marginTop: 4 }}>
              {fields.has('title') ? (
                <label className="stack" style={{ gap: 4 }}>
                  <span className="hint">Titel</span>
                  <input className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={instanceName} />
                </label>
              ) : null}
              {fields.has('note') ? (
                <label className="stack" style={{ gap: 4 }}>
                  <span className="hint">Eigener Text (auf allen Plaketten)</span>
                  <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Gepflegt vom Obst- und Gartenbauverein" />
                </label>
              ) : null}
            </div>
          ) : null}
          <span className="hint">
            {kind === 'trees'
              ? 'Groß steht die Sorte (nur bestimmte oder vermutete Sorten); ohne Sorte erscheint „Baum <Nummer>“. Je mehr Angaben, desto kleiner die Schrift.'
              : 'Je mehr Angaben, desto kleiner die Schrift.'}{' '}
            Ohne QR-Code nimmt der Text die ganze Plakette ein.
          </span>
        </div>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <a className="btn" aria-disabled={!count} href={count ? query('pdf') : undefined}>
            <Icon name="printer" /> PDF ({count})
          </a>
          <a className="btn secondary" aria-disabled={!count} href={count ? query('svg') : undefined}>
            <Icon name="download" /> SVG
          </a>
        </div>
        {previewId ? (
          <div className="stack" style={{ gap: 4 }}>
            <span className="hint">Vorschau{count > 1 ? ' (erste ausgewählte Plakette)' : ''}:</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${query('svg', [previewId], texts)}&inline=1`} alt="Vorschau der Plakette" style={{ width: '100%', maxWidth: 420, border: '1px solid var(--border)', borderRadius: 6, background: '#fff' }} />
          </div>
        ) : null}
      </div>

      {kind === 'trees' ? (
        <>
          <div className="row-between">
            <Chips options={meadows.map((m) => ({ value: m.id, label: m.name }))} value={meadow} onChange={setMeadow} allowDeselect />
            <div className="row">
              <button className="btn secondary compact" onClick={() => setSel(new Set([...sel, ...shown.map((t) => t.id)]))}>
                Alle angezeigten wählen
              </button>
              <button className="btn ghost compact" onClick={() => setSel(new Set())}>
                Auswahl leeren
              </button>
            </div>
          </div>
          <ul className="list">
            {shown.map((t) => (
              <li key={t.id}>
                <label className="list-item" style={{ cursor: 'pointer', borderColor: sel.has(t.id) ? 'var(--primary)' : undefined }}>
                  <input type="checkbox" checked={sel.has(t.id)} onChange={() => toggle(sel, setSel, t.id)} style={{ width: 26, height: 26, accentColor: 'var(--primary)', flex: 'none' }} />
                  <span className={`tree-num ${t.worst_status ?? ''}`}>{t.label ?? '?'}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="bold" style={{ display: 'block' }}>
                      {t.varieties ?? 'Sorte offen'}
                    </span>
                    <span className="muted small">
                      {t.meadow_name ?? 'ohne Fläche'} · <span className="mono">{t.short_id}</span>
                    </span>
                  </span>
                  <a href={`/b/${t.short_id}`} target="_blank" rel="noopener" className="small" onClick={(e) => e.stopPropagation()}>
                    Infoseite
                  </a>
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <div className="row">
            <button className="btn secondary compact" onClick={() => setSelM(new Set(meadows.map((m) => m.id)))}>
              Alle wählen
            </button>
            <button className="btn ghost compact" onClick={() => setSelM(new Set())}>
              Auswahl leeren
            </button>
          </div>
          {meadows.length ? (
            <ul className="list">
              {meadows.map((m) => (
                <li key={m.id}>
                  <label className="list-item" style={{ cursor: 'pointer', borderColor: selM.has(m.id) ? 'var(--primary)' : undefined }}>
                    <input type="checkbox" checked={selM.has(m.id)} onChange={() => toggle(selM, setSelM, m.id)} style={{ width: 26, height: 26, accentColor: 'var(--primary)', flex: 'none' }} />
                    <Icon name="vector-polygon" color="var(--primary)" />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="bold" style={{ display: 'block' }}>
                        {m.name}
                      </span>
                      <span className="muted small">
                        {m.tree_count} {m.tree_count === 1 ? 'Baum' : 'Bäume'}
                      </span>
                    </span>
                    {m.short_id ? (
                      <a href={`/w/${m.short_id}`} target="_blank" rel="noopener" className="small" onClick={(e) => e.stopPropagation()}>
                        Flächenseite
                      </a>
                    ) : null}
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Noch keine Flächen.</p>
          )}
        </>
      )}
    </div>
  );
}
