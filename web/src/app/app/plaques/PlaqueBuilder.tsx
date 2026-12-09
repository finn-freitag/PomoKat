'use client';

import { useMemo, useState } from 'react';

import { Chips } from '@/components/edit';
import { Icon } from '@/components/Icon';

type T = { id: string; label: string | null; short_id: string; meadow_id: string | null; meadow_name: string | null; varieties: string | null };

export function PlaqueBuilder({ trees, meadows }: { trees: T[]; meadows: { id: string; name: string }[] }) {
  const [meadow, setMeadow] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [layout, setLayout] = useState<'sheet' | 'single'>('sheet');
  const [label, setLabel] = useState(true);
  const shown = useMemo(() => trees.filter((t) => !meadow || t.meadow_id === meadow), [trees, meadow]);
  const ids = [...sel].filter((id) => trees.some((t) => t.id === id));
  const url = (format: string) => `/api/v1/plaques?ids=${ids.join(',')}&format=${format}&layout=${layout}&label=${label ? 1 : 0}`;

  function toggle(id: string) {
    const n = new Set(sel);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSel(n);
  }

  return (
    <div className="stack-lg">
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
        <label className="check">
          <input type="checkbox" checked={label} onChange={(e) => setLabel(e.target.checked)} />
          <span>Baumnummer und Fläche aufdrucken</span>
        </label>
        <div className="row">
          <a className={`btn ${ids.length ? '' : 'disabled'}`} aria-disabled={!ids.length} href={ids.length ? url('pdf') : undefined}>
            <Icon name="printer" /> PDF ({ids.length})
          </a>
          <a className="btn secondary" aria-disabled={!ids.length} href={ids.length ? url('svg') : undefined}>
            <Icon name="download" /> SVG
          </a>
          {ids.length === 1 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url('svg')} alt="Vorschau der Plakette" style={{ height: 110, border: '1px solid var(--border)', borderRadius: 6, background: '#fff' }} />
          ) : null}
        </div>
      </div>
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
              <input type="checkbox" checked={sel.has(t.id)} onChange={() => toggle(t.id)} style={{ width: 26, height: 26, accentColor: 'var(--primary)' }} />
              <span className="mono bold" style={{ width: 80 }}>
                {t.short_id}
              </span>
              <span style={{ flex: 1 }}>
                Baum {t.label ?? '?'} · {t.meadow_name ?? 'ohne Fläche'}
                <span className="muted small"> · {t.varieties ?? 'Sorte offen'}</span>
              </span>
              <a href={`/b/${t.short_id}`} target="_blank" rel="noopener" className="small" onClick={(e) => e.stopPropagation()}>
                Infoseite
              </a>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
