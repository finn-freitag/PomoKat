'use client';

import { useState, useTransition } from 'react';

import { buildCustomWmsUrl, parseCustomWmsUrl, splitCustomWmsInput, type PublicVisibility, type VisibilityOverride } from '@pomokat/shared';
import { VisibilityEditor } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { setTileSource } from '../actions';
import { saveAccountVisibility } from './actions';

export function TileSourcePicker({ sources, value, customUrl }: { sources: { id: string; name: string; description: string }[]; value: string; customUrl: string }) {
  const initialWms = parseCustomWmsUrl(customUrl);
  const [sel, setSel] = useState(value);
  const [customKind, setCustomKind] = useState<'xyz' | 'wms'>(initialWms ? 'wms' : 'xyz');
  const [url, setUrl] = useState(initialWms ? '' : customUrl);
  const [wmsBase, setWmsBase] = useState(initialWms ? initialWms.baseUrl : '');
  const [wmsLayers, setWmsLayers] = useState(initialWms ? initialWms.layers : '');
  const [wmsFormat, setWmsFormat] = useState<'image/jpeg' | 'image/png'>(initialWms?.format ?? 'image/jpeg');
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save(id: string, u: string) {
    setSel(id);
    start(async () => {
      const r = await setTileSource(id, u);
      setMsg(r.ok ? 'Gespeichert.' : (r.error ?? 'Fehler'));
    });
  }

  function onWmsBaseChange(next: string) {
    const split = splitCustomWmsInput(next);
    if (split.layers && !wmsLayers.trim()) {
      setWmsBase(split.baseUrl);
      setWmsLayers(split.layers);
      setWmsFormat(split.format);
    } else {
      setWmsBase(next);
    }
  }

  function saveCustom() {
    if (customKind === 'xyz') {
      save('custom', url);
      return;
    }
    if (/\{bbox(?:-epsg-3857)?\}/i.test(wmsBase.trim())) {
      save('custom', wmsBase.trim());
      return;
    }
    const built = buildCustomWmsUrl(wmsBase, wmsLayers, wmsFormat);
    if (!built) {
      setMsg('Bitte HTTPS-WMS-URL und Layer-Namen angeben.');
      return;
    }
    save('custom', built);
  }

  return (
    <div className="stack">
      {sources.map((s) => (
        <label key={s.id} className="list-item" style={{ cursor: 'pointer', borderColor: sel === s.id ? 'var(--primary)' : undefined, background: sel === s.id ? 'var(--primary-soft)' : undefined }}>
          <input
            type="radio"
            name="tile"
            checked={sel === s.id}
            onChange={() => (s.id === 'custom' ? setSel('custom') : save(s.id, customKind === 'wms' ? (buildCustomWmsUrl(wmsBase, wmsLayers, wmsFormat) || customUrl) : url))}
            style={{ width: 24, height: 24, accentColor: 'var(--primary)' }}
          />
          <span>
            <b>{s.name}</b>
            <span className="muted small" style={{ display: 'block' }}>
              {s.description}
            </span>
          </span>
        </label>
      ))}
      {sel === 'custom' ? (
        <div className="card stack" style={{ background: 'var(--surface-alt)' }}>
          <div className="row" role="radiogroup" aria-label="Art der eigenen Kartenquelle">
            <button type="button" className={`btn ${customKind === 'xyz' ? '' : 'secondary'} compact`} onClick={() => setCustomKind('xyz')}>
              XYZ-Kacheln
            </button>
            <button type="button" className={`btn ${customKind === 'wms' ? '' : 'secondary'} compact`} onClick={() => setCustomKind('wms')}>
              WMS-Dienst
            </button>
          </div>
          {customKind === 'xyz' ? (
            <div className="stack" style={{ gap: 6 }}>
              <label htmlFor="custom-xyz-url" className="bold small">
                Kachel-URL (XYZ)
              </label>
              <input
                id="custom-xyz-url"
                className="input"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setMsg(null);
                }}
                placeholder="https://example.org/tiles/{z}/{x}/{y}.jpg"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              <div className="stack" style={{ gap: 4 }}>
                <label htmlFor="custom-wms-url" className="bold small">
                  WMS-Dienst-URL (HTTPS)
                </label>
                <input
                  id="custom-wms-url"
                  className="input"
                  value={wmsBase}
                  onChange={(e) => {
                    onWmsBaseChange(e.target.value);
                    setMsg(null);
                  }}
                  placeholder="https://example.org/ows/wms"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </div>
              <div className="stack" style={{ gap: 4 }}>
                <label htmlFor="custom-wms-layers" className="bold small">
                  WMS-Layer
                </label>
                <input
                  id="custom-wms-layers"
                  className="input"
                  value={wmsLayers}
                  onChange={(e) => {
                    setWmsLayers(e.target.value);
                    setMsg(null);
                  }}
                  placeholder="z. B. nw_dop_rgb oder dop20"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </div>
              <div className="row" style={{ gap: 8 }}>
                <label htmlFor="custom-wms-format" className="small muted">
                  Format:
                </label>
                <select id="custom-wms-format" className="input" style={{ width: 'auto' }} value={wmsFormat} onChange={(e) => setWmsFormat(e.target.value as 'image/jpeg' | 'image/png')}>
                  <option value="image/jpeg">JPEG (Luftbild)</option>
                  <option value="image/png">PNG (transparent)</option>
                </select>
              </div>
            </div>
          )}
          <div className="row">
            <button type="button" className="btn" disabled={pending} onClick={saveCustom}>
              <Icon name="content-save" /> Speichern
            </button>
          </div>
        </div>
      ) : null}
      {msg ? <span className="hint" role="status">{msg}</span> : null}
      <p className="hint" style={{ margin: 0 }}>
        Datenschutz-Hinweis: Kartenkacheln werden direkt von deinem Browser beim gewählten Anbieter abgerufen (technisch bedingt mit deiner IP-Adresse; ein Referrer wird nur an OpenStreetMap gesendet und enthält nur die Domain). OpenStreetMap wird von der OpenStreetMap Foundation (Großbritannien) betrieben; die amtlichen DOP-Dienste der Bundesländer laufen auf Servern deutscher Behörden.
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
          type="button"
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
        {msg ? <span className="hint" role="status">{msg}</span> : null}
      </div>
    </div>
  );
}
