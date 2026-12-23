'use client';

import { useState, useTransition } from 'react';

import type { PublicVisibility, VisibilityOverride } from '@pomokat/shared';
import { VisibilityEditor } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { setTileSource } from '../actions';
import { saveAccountVisibility } from './actions';

export function TileSourcePicker({ sources, value, customUrl }: { sources: { id: string; name: string; description: string }[]; value: string; customUrl: string }) {
  const [sel, setSel] = useState(value);
  const [url, setUrl] = useState(customUrl);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function save(id: string, u = url) {
    setSel(id);
    start(async () => {
      const r = await setTileSource(id, u);
      setMsg(r.ok ? 'Gespeichert.' : (r.error ?? 'Fehler'));
    });
  }
  return (
    <div className="stack">
      {sources.map((s) => (
        <label key={s.id} className="list-item" style={{ cursor: 'pointer', borderColor: sel === s.id ? 'var(--primary)' : undefined, background: sel === s.id ? 'var(--primary-soft)' : undefined }}>
          <input type="radio" name="tile" checked={sel === s.id} onChange={() => (s.id === 'custom' ? setSel('custom') : save(s.id))} style={{ width: 24, height: 24, accentColor: 'var(--primary)' }} />
          <span>
            <b>{s.name}</b>
            <span className="muted small" style={{ display: 'block' }}>
              {s.description}
            </span>
          </span>
        </label>
      ))}
      {sel === 'custom' ? (
        <div className="row">
          <input className="input" style={{ flex: 1 }} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.org/tiles/{z}/{x}/{y}.jpg" aria-label="Kachel-URL" />
          <button className="btn" disabled={pending} onClick={() => save('custom', url)}>
            <Icon name="content-save" /> Speichern
          </button>
        </div>
      ) : null}
      {msg ? <span className="hint">{msg}</span> : null}
      <p className="hint" style={{ margin: 0 }}>
        Datenschutz-Hinweis: Kartenkacheln werden direkt von deinem Browser beim gewählten Anbieter abgerufen (ohne Referrer, aber technisch bedingt mit deiner IP-Adresse). Esri World Imagery wird von Esri Inc. (USA) bereitgestellt; die amtlichen DOP-Dienste (NRW, Bayern) laufen auf Servern deutscher Behörden.
      </p>
    </div>
  );
}

export function AccountVisibility({ value, base }: { value: VisibilityOverride; base: PublicVisibility }) {
  const [v, setV] = useState<VisibilityOverride>(value ?? {});
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="stack">
      <VisibilityEditor value={v} parent={base} onChange={setV} inheritLabel={null} />
      <div className="row">
        <button
          className="btn"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await saveAccountVisibility(v);
              setMsg('Gespeichert.');
            })
          }>
          <Icon name="content-save" /> Sichtbarkeit speichern
        </button>
        {msg ? <span className="hint">{msg}</span> : null}
      </div>
    </div>
  );
}
