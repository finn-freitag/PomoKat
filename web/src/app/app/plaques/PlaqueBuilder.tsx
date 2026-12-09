'use client';

import { useMemo, useState } from 'react';

import type { DeterminationStatus } from '@pomokat/shared';
import { Chips } from '@/components/edit';
import { Icon } from '@/components/Icon';

type T = { id: string; label: string | null; short_id: string; meadow_id: string | null; meadow_name: string | null; varieties: string | null; worst_status: DeterminationStatus | null };
type M = { id: string; name: string; tree_count: number; short_id: string | null };

export function PlaqueBuilder({ trees, meadows, initialMeadow }: { trees: T[]; meadows: M[]; initialMeadow: string | null }) {
  const [kind, setKind] = useState<'trees' | 'meadows'>('trees');
  const [meadow, setMeadow] = useState<string | null>(initialMeadow);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [selM, setSelM] = useState<Set<string>>(new Set(initialMeadow ? [initialMeadow] : []));
  const [layout, setLayout] = useState<'sheet' | 'single'>('sheet');
  const [label, setLabel] = useState(true);
  const shown = useMemo(() => trees.filter((t) => !meadow || t.meadow_id === meadow), [trees, meadow]);
  const ids = [...sel].filter((id) => trees.some((t) => t.id === id));
  const mids = [...selM].filter((id) => meadows.some((m) => m.id === id));
  const count = kind === 'trees' ? ids.length : mids.length;
  const query = (format: string, list: string[] = kind === 'trees' ? ids : mids) =>
    `/api/v1/plaques?${kind === 'trees' ? 'ids' : 'meadows'}=${list.join(',')}&format=${format}&layout=${layout}&label=${label ? 1 : 0}`;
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
        {kind === 'trees' ? (
          <label className="check">
            <input type="checkbox" checked={label} onChange={(e) => setLabel(e.target.checked)} />
            <span>
              Baumnummer und Fläche klein aufdrucken
              <span className="hint">Groß steht die Sorte (nur bestimmte oder vermutete Sorten). Ohne Sorte erscheint „Baum &lt;Nummer&gt;“.</span>
            </span>
          </label>
        ) : null}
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
            <img src={`${query('svg', [previewId])}&inline=1`} alt="Vorschau der Plakette" style={{ width: '100%', maxWidth: 420, border: '1px solid var(--border)', borderRadius: 6, background: '#fff' }} />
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
